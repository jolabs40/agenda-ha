"""Commands to the devices of an agenda.

Every command carries a context of Agenda's own, so that a change made by someone
else can be told apart: the agenda then leaves that device alone for a while (a
hold). A device unavailable when its state is due gets it when it comes back. A
device that does not show its state a while after the command gets it once more; if
it still does not, a repair issue and an event tell the user. A device without feedback
(assumed state) gets its command once, unchecked, and such commands go one at a time
across all agendas, since they mostly travel by radio.
"""

from __future__ import annotations

import asyncio
from collections import deque
from collections.abc import Callable, Coroutine, Mapping
import copy
from datetime import datetime
import logging
from typing import TYPE_CHECKING, Any

import voluptuous as vol

from homeassistant.core import Context, Event, HomeAssistant, State, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry as er, issue_registry as ir
from homeassistant.helpers.event import async_call_later, async_track_state_change_event
from homeassistant.util import dt as dt_util

from . import devices, rename
from .const import (
    AVAILABLE_DELAY_S,
    CHECK_DELAY_S,
    CHECK_MOVING_TRIES,
    DOMAIN,
    DOMAIN_DATA,
    EVENT_APPLIED,
    EVENT_FAILED,
    RADIO_GAP_S,
    SWITCHED_ON_DELAY_S,
    TIMED_END_DELAY_S,
    UNAVAILABLE_WARN_S,
    UNDO_DELAY_S,
    UNDO_MAX,
    UNDO_WINDOW_S,
)

if TYPE_CHECKING:
    from .manager import Agenda
    from .recurrence import Occurrence

_LOGGER = logging.getLogger(__name__)

SERVICE_TIMEOUT_S = 30
OWN_CONTEXTS = 64
# last steps kept for the diagnostics
JOURNAL_SIZE = 80


def _shown(state: State) -> dict[str, Any]:
    """What a device shows, as far as the agenda is concerned."""
    keys = ("temperature", "preset_mode", "hvac_action", "current_position", "brightness", "requested_state")
    return {"state": state.state, **{k: state.attributes[k] for k in keys if k in state.attributes}}


def _setpoint(attributes: Mapping[str, Any]) -> tuple[Any, ...]:
    return tuple(attributes.get(k) for k in ("temperature", "target_temp_low", "target_temp_high", "preset_mode"))


def _issue_id(entry_id: str, entity_id: str) -> str:
    return f"not_applied_{entry_id}_{entity_id}"


class RadioGate:
    """Shared by all agendas: two radio commands sent at once can collide, and a device
    without feedback never tells that it missed one."""

    def __init__(self) -> None:
        self.lock = asyncio.Lock()
        self.last = 0.0


def _radio(hass: HomeAssistant) -> RadioGate:
    return hass.data[DOMAIN_DATA].setdefault("radio", RadioGate())


@callback
def async_remove_issues(hass: HomeAssistant, entry_id: str) -> None:
    """Drop the repair issues of a deleted agenda."""
    prefix = _issue_id(entry_id, "")
    for domain, issue_id in list(ir.async_get(hass).issues):
        if domain == DOMAIN and issue_id.startswith(prefix):
            ir.async_delete_issue(hass, DOMAIN, issue_id)


class Control:
    """Sends the agenda's state to its devices and keeps an eye on them."""

    def __init__(self, agenda: Agenda) -> None:
        self.agenda = agenda
        self.hass = agenda.hass
        # state last sent to each device
        self.applied: dict[str, dict[str, Any]] = {}
        # devices that were unavailable when their state was due
        self.waiting: set[str] = set()
        # last mode other than off seen on each thermostat
        self.last_mode: dict[str, str] = {}
        # devices someone else moved away from their state since the last command
        self.touched: set[str] = set()
        # devices changed by hand, left alone until then (None: until the schedule is resumed)
        self.holds: dict[str, datetime | None] = {}
        # thermostats whose change by hand was switching them off, with their setpoint then:
        # switched back on as they were, they take the agenda's state again
        self._switched_off: dict[str, tuple[Any, ...]] = {}
        # Versatile Thermostats in a timed preset begun while they followed the agenda, with the
        # state they followed: at its end they put it back, though the agenda may want another
        self._timed: dict[str, dict[str, Any]] = {}
        self._own: deque[str] = deque(maxlen=OWN_CONTEXTS)
        # when each device changed by hand was last put back (setting undo)
        self._undone: dict[str, list[float]] = {}
        self._timers: dict[str, Callable[[], None]] = {}
        # warnings pending for devices unavailable when their state was due
        self._away: dict[str, Callable[[], None]] = {}
        self._unsub: Callable[[], None] | None = None
        self.journal: deque[dict[str, Any]] = deque(maxlen=JOURNAL_SIZE)

    def note(self, entity_id: str, step: str, **details: Any) -> None:
        """Keep a step for the diagnostics."""
        self.journal.append({"at": dt_util.utcnow().isoformat(), "entity_id": entity_id, "step": step, **details})

    def own(self, context: Context | None) -> bool:
        """Whether a state change comes from one of Agenda's commands."""
        return context is not None and (context.id in self._own or context.parent_id in self._own)

    def held(self, entity_id: str, at: datetime | None = None) -> bool:
        """Whether a device changed by hand is still left alone."""
        if entity_id not in self.holds:
            return False
        until = self.holds[entity_id]
        return until is None or until > (at or dt_util.utcnow())

    @callback
    def track(self) -> None:
        """Follow the linked devices; forget those no longer linked."""
        self._unfollow()
        linked = set(self.agenda.linked)
        for entity_id in set(self.applied) | self.waiting | self.touched:
            if entity_id not in linked:
                self.applied.pop(entity_id, None)
                ir.async_delete_issue(self.hass, DOMAIN, _issue_id(self.agenda.entry_id, entity_id))
        self.waiting &= linked
        self.touched &= linked
        self.holds = {e: until for e, until in self.holds.items() if e in linked}
        self._switched_off = {e: setpoint for e, setpoint in self._switched_off.items() if e in linked}
        self._timed = {e: wanted for e, wanted in self._timed.items() if e in linked}
        self._undone = {e: times for e, times in self._undone.items() if e in linked}
        for entity_id in linked:
            state = self.hass.states.get(entity_id)
            if state is not None:
                self._remember_mode(entity_id, state)
        if linked:
            self._unsub = async_track_state_change_event(self.hass, sorted(linked), self._on_change)

    @callback
    def rename(self, old: str, new: str) -> bool:
        """An entity got a new id: what is kept about it goes with it. track() follows."""
        changed = False
        for kept in (self.applied, self.holds, self.last_mode, self._switched_off, self._undone, self._timed):
            changed |= rename.in_keys(kept, old, new)
        changed |= rename.in_set(self.waiting, old, new)
        changed |= rename.in_set(self.touched, old, new)
        if cancel := self._away.pop(old, None):
            cancel()
            self._warn_if_away(new)
        return changed

    @callback
    def stop(self) -> None:
        self._unfollow()
        for cancel in self._away.values():
            cancel()
        self._away.clear()

    @callback
    def _unfollow(self) -> None:
        if self._unsub:
            self._unsub()
            self._unsub = None
        for cancel in self._timers.values():
            cancel()
        self._timers.clear()

    @callback
    def _warn_if_away(self, entity_id: str) -> None:
        """Log a device only if it stays unavailable: at startup, many come up late."""
        if cancel := self._away.pop(entity_id, None):
            cancel()

        @callback
        def _warn(_now: datetime) -> None:
            self._away.pop(entity_id, None)
            state = self.hass.states.get(entity_id)
            if entity_id not in self.waiting:
                return
            if state is None and er.async_get(self.hass).async_get(entity_id) is None:
                _LOGGER.warning(
                    "Agenda %s: %s does not exist, renamed or removed? It can be unchecked in the devices of the agenda",
                    self.agenda.name,
                    entity_id,
                )
            elif state is None or devices.unavailable(state.state, state.attributes):
                _LOGGER.warning(
                    "Agenda %s: %s has been unavailable for %d minutes, it will get its state when it is back",
                    self.agenda.name,
                    entity_id,
                    UNAVAILABLE_WARN_S // 60,
                )

        self._away[entity_id] = async_call_later(self.hass, UNAVAILABLE_WARN_S, _warn)

    @callback
    def assume(self, wanted: dict[str, Any] | None) -> None:
        """Take the devices as already in this state, without sending anything."""
        for entity_id in self.agenda.linked:
            if wanted is None:
                self.applied.pop(entity_id, None)
            else:
                self.applied[entity_id] = copy.deepcopy(wanted)

    def _remember_mode(self, entity_id: str, state: State) -> None:
        if devices.domain_of(entity_id) == "climate" and state.state not in ("off", "unknown", "unavailable"):
            self.last_mode[entity_id] = state.state

    @callback
    def _on_change(self, event: Event) -> None:
        entity_id = event.data["entity_id"]
        old: State | None = event.data.get("old_state")
        new: State | None = event.data.get("new_state")
        if new is None:
            return
        self._remember_mode(entity_id, new)
        self.agenda.preheater.device_changed(entity_id, new)
        if devices.unavailable(new.state, new.attributes):
            return
        if entity_id in self.waiting and (old is None or devices.unavailable(old.state, old.attributes)):
            self._later(entity_id, AVAILABLE_DELAY_S, self._async_back)
            return
        wanted = self.applied.get(entity_id)
        followed = self._timed.get(entity_id)
        if followed is not None and not devices.timed_preset(new.attributes):
            del self._timed[entity_id]
            if not self.own(new.context) and devices.reached(entity_id, new.state, new.attributes, followed):
                self.note(entity_id, "timed preset over", shown=_shown(new))
                self._later(entity_id, TIMED_END_DELAY_S, self._async_timed_end)
                return
        elif (
            devices.timed_preset(new.attributes)
            and not (old is not None and devices.timed_preset(old.attributes))
            and wanted is not None
            and old is not None
            and not self.held(entity_id)
            and devices.reached(entity_id, old.state, old.attributes, wanted)
        ):
            self._timed[entity_id] = copy.deepcopy(wanted)
        if (
            wanted is not None
            and old is not None
            and not self.own(new.context)
            and devices.reached(entity_id, old.state, old.attributes, wanted)
            and not devices.reached(entity_id, new.state, new.attributes, wanted)
        ):
            self.touched.add(entity_id)
            self.note(entity_id, "changed by hand", shown=_shown(new), user=new.context.user_id)
            if self._mode(entity_id, new) == "off":
                self._switched_off[entity_id] = _setpoint(devices.asked(entity_id, old.state, old.attributes)[1])
            else:
                self._switched_off.pop(entity_id, None)
            self.agenda.manual_change(entity_id)
        elif entity_id in self.holds and not self.own(new.context):
            # put back as the agenda wants it now: the agenda takes it back. What it sent
            # last may be older, or unknown after a restart
            now_wanted, _ = self.agenda.desired()
            if now_wanted is not None and devices.reached(entity_id, new.state, new.attributes, now_wanted):
                self.note(entity_id, "put back by hand", shown=_shown(new))
                self._switched_off.pop(entity_id, None)
                self.agenda.manual_end(entity_id)
            elif (
                entity_id in self._switched_off
                and old is not None
                and self._mode(entity_id, old) == "off"
                and self._mode(entity_id, new) != "off"
            ):
                self._later(entity_id, SWITCHED_ON_DELAY_S, self._async_switched_on)

    @staticmethod
    def _mode(entity_id: str, state: State) -> str | None:
        """The mode of a thermostat as it was asked, None for another device."""
        if devices.domain_of(entity_id) != "climate":
            return None
        return devices.asked(entity_id, state.state, state.attributes)[0]

    @callback
    def _later(self, entity_id: str, delay: float, job: Callable[..., Coroutine[Any, Any, None]], *args: Any) -> None:
        """Run job(entity_id, *args) after a delay; one pending job per device."""
        if cancel := self._timers.pop(entity_id, None):
            cancel()

        @callback
        def _run(_now: datetime) -> None:
            self._timers.pop(entity_id, None)
            self.hass.async_create_background_task(job(entity_id, *args), f"{DOMAIN} {self.agenda.name} {entity_id}")

        self._timers[entity_id] = async_call_later(self.hass, delay, _run)

    async def async_apply(
        self,
        entity_id: str,
        wanted: dict[str, Any],
        reason: str,
        occ: Occurrence | None = None,
        attempt: int = 1,
    ) -> None:
        """Send the state to one device. The caller holds the agenda's run lock."""
        agenda = self.agenda
        state = self.hass.states.get(entity_id)
        if state is None or devices.unavailable(state.state, state.attributes):
            self.note(entity_id, "unavailable", reason=reason, wanted=copy.deepcopy(wanted))
            if entity_id not in self.waiting:
                _LOGGER.debug(
                    "Agenda %s: %s is not available, it will get its state when it is back", agenda.name, entity_id
                )
                self._warn_if_away(entity_id)
            self.waiting.add(entity_id)
            if cancel := self._timers.pop(entity_id, None):
                cancel()
            return
        self.waiting.discard(entity_id)
        self.touched.discard(entity_id)
        context = Context()
        self._own.append(context.id)
        calls = devices.plan(entity_id, state.state, state.attributes, wanted, self.last_mode.get(entity_id))
        assumed = bool(state.attributes.get("assumed_state"))
        self.note(
            entity_id,
            "sent" if calls else "nothing to send",
            reason=reason,
            attempt=attempt,
            wanted=copy.deepcopy(wanted),
            shown=_shown(state),
            calls=[f"{domain}.{service} {data}" for domain, service, data in calls],
        )
        if calls:
            event = agenda.event(occ.event_id) if occ else None
            data = {
                **self._event_data(entity_id, wanted),
                "reason": reason,
                "event": {"id": event["id"], "name": agenda.label(event)} if event else None,
                **agenda.preheater.event_data(reason),
            }
            if assumed:
                gate = _radio(self.hass)
                async with gate.lock:
                    wait = gate.last + RADIO_GAP_S - self.hass.loop.time()
                    if wait > 0:
                        await asyncio.sleep(wait)
                    self.hass.bus.async_fire(EVENT_APPLIED, data, context=context)
                    await self._async_send(entity_id, calls, context)
                    gate.last = self.hass.loop.time()
            else:
                # fired first, the event is the origin of the context: the logbook then shows the
                # agenda as the cause of the device's changes
                self.hass.bus.async_fire(EVENT_APPLIED, data, context=context)
                await self._async_send(entity_id, calls, context)
        self.applied[entity_id] = copy.deepcopy(wanted)
        agenda.preheater.applied(entity_id, wanted)
        if assumed:
            # no feedback: its state is only Home Assistant's guess, so there is nothing to check,
            # and sending again could move a single-button shutter the other way
            if cancel := self._timers.pop(entity_id, None):
                cancel()
            ir.async_delete_issue(self.hass, DOMAIN, _issue_id(agenda.entry_id, entity_id))
            return
        self._later(
            entity_id, CHECK_DELAY_S, self._async_check, wanted, attempt, 0, state.attributes.get("current_position")
        )

    async def _async_send(self, entity_id: str, calls: list[tuple[str, str, dict[str, Any]]], context: Context) -> None:
        name = self.agenda.name
        for domain, service, data in calls:
            try:
                async with asyncio.timeout(SERVICE_TIMEOUT_S):
                    await self.hass.services.async_call(
                        domain, service, {"entity_id": entity_id, **data}, blocking=True, context=context
                    )
                _LOGGER.debug("Agenda %s: %s.%s %s %s", name, domain, service, entity_id, data)
            # vol.Invalid: an input_number refuses a value out of its range that way
            except (HomeAssistantError, TimeoutError, ValueError, vol.Invalid) as err:
                _LOGGER.error("Agenda %s: %s refused %s.%s %s: %s", name, entity_id, domain, service, data, err)
                self.note(entity_id, "refused", call=f"{domain}.{service} {data}", error=repr(err))
                return

    @callback
    def undo(self, entity_id: str) -> bool:
        """Put a device changed by hand back soon; False when it was changed back too often."""
        now = self.hass.loop.time()
        recent = [t for t in self._undone.get(entity_id, []) if now - t < UNDO_WINDOW_S]
        if len(recent) >= UNDO_MAX:
            self._undone.pop(entity_id, None)
            return False
        self._undone[entity_id] = [*recent, now]
        self._later(entity_id, UNDO_DELAY_S, self._async_undo)
        return True

    async def _async_undo(self, entity_id: str) -> None:
        agenda = self.agenda
        async with agenda.run_lock:
            if not agenda.enabled or entity_id not in agenda.linked or self.held(entity_id):
                return
            wanted, occ = agenda.desired()
            state = self.hass.states.get(entity_id)
            if wanted is None or state is None or not devices.accepts(agenda.kind, wanted):
                return
            if devices.reached(entity_id, state.state, state.attributes, wanted):
                return
            _LOGGER.info("Agenda %s: %s changed by hand, put back", agenda.name, entity_id)
            await self.async_apply(entity_id, wanted, "undo", occ)

    def _event_data(self, entity_id: str, wanted: dict[str, Any]) -> dict[str, Any]:
        agenda = self.agenda
        return {
            "agenda": agenda.name,
            "entry_id": agenda.entry_id,
            "entity_id": entity_id,
            "state": copy.deepcopy(wanted),
            "label": agenda.state_label(wanted),
        }

    async def _async_back(self, entity_id: str) -> None:
        """A device is back: it gets the state wanted now, not the one it missed."""
        agenda = self.agenda
        async with agenda.run_lock:
            if entity_id not in self.waiting or entity_id not in agenda.linked:
                return
            wanted, occ = agenda.desired()
            if not agenda.enabled or wanted is None or not devices.accepts(agenda.kind, wanted) or self.held(entity_id):
                self.waiting.discard(entity_id)
                return
            _LOGGER.info("Agenda %s: %s is back", agenda.name, entity_id)
            await self.async_apply(entity_id, wanted, "available", occ)

    async def _async_switched_on(self, entity_id: str) -> None:
        """A thermostat switched off by hand is on again: that change by hand is over.

        It gets the agenda's state, unless it was given another setpoint meanwhile, or the
        agenda wants it off: switching it on is then the change by hand.
        """
        agenda = self.agenda
        async with agenda.run_lock:
            state = self.hass.states.get(entity_id)
            if entity_id not in self._switched_off or not self.held(entity_id) or state is None:
                return
            if devices.unavailable(state.state, state.attributes) or self._mode(entity_id, state) == "off":
                return
            before = self._switched_off.pop(entity_id)
            if _setpoint(devices.asked(entity_id, state.state, state.attributes)[1]) != before:
                return
            wanted, occ = agenda.desired()
            if (
                not agenda.enabled
                or entity_id not in agenda.linked
                or wanted is None
                or wanted.get("type") == "off"
                or not devices.accepts(agenda.kind, wanted)
            ):
                return
            self.note(entity_id, "switched on by hand", shown=_shown(state))
            _LOGGER.info("Agenda %s: %s switched on by hand, back to the agenda", agenda.name, entity_id)
            agenda.manual_end(entity_id)
            await self.async_apply(entity_id, wanted, "manual_end", occ)

    async def _async_timed_end(self, entity_id: str) -> None:
        """The timed preset of a thermostat that followed the agenda is over: the agenda's
        state of now, not the one it had when the timed preset began."""
        agenda = self.agenda
        async with agenda.run_lock:
            state = self.hass.states.get(entity_id)
            if state is None or devices.unavailable(state.state, state.attributes):
                return
            if devices.timed_preset(state.attributes):
                return
            wanted, occ = agenda.desired()
            if (
                not agenda.enabled
                or entity_id not in agenda.linked
                or wanted is None
                or not devices.accepts(agenda.kind, wanted)
            ):
                return
            agenda.manual_end(entity_id)
            if devices.reached(entity_id, state.state, state.attributes, wanted):
                return
            _LOGGER.info("Agenda %s: timed preset of %s over, back to the agenda", agenda.name, entity_id)
            await self.async_apply(entity_id, wanted, "manual_end", occ)

    async def _async_check(
        self, entity_id: str, wanted: dict[str, Any], attempt: int, tries: int, position: Any = None
    ) -> None:
        """position: where a cover was at the previous look, to tell whether it is still moving."""
        agenda = self.agenda
        if (
            not agenda.enabled
            or entity_id not in agenda.linked
            or self.applied.get(entity_id) != wanted
            or entity_id in self.touched
            or entity_id in self.waiting
        ):
            return
        state = self.hass.states.get(entity_id)
        if state is None or devices.unavailable(state.state, state.attributes):
            self.waiting.add(entity_id)
            return
        if devices.reached(entity_id, state.state, state.attributes, wanted):
            self.note(entity_id, "checked", shown=_shown(state))
            ir.async_delete_issue(self.hass, DOMAIN, _issue_id(agenda.entry_id, entity_id))
            return
        now_at = state.attributes.get("current_position")
        if tries < CHECK_MOVING_TRIES and (
            devices.moving(entity_id, state.state) or devices.progressing(entity_id, position, now_at)
        ):
            self._later(entity_id, CHECK_DELAY_S, self._async_check, wanted, attempt, tries + 1, now_at)
            return
        self.note(entity_id, "not shown", attempt=attempt, shown=_shown(state))
        if attempt == 1:
            _LOGGER.info("Agenda %s: %s does not show %s, sending it again", agenda.name, entity_id, wanted)
            async with agenda.run_lock:
                if self.applied.get(entity_id) == wanted:
                    wanted_now, occ = agenda.desired()
                    if wanted_now == wanted:
                        await self.async_apply(entity_id, wanted, "retry", occ, attempt=2)
            return
        self._report(entity_id, wanted, state)

    def _report(self, entity_id: str, wanted: dict[str, Any], state: State) -> None:
        agenda = self.agenda
        label = agenda.state_label(wanted) or str(wanted)
        name = state.attributes.get("friendly_name") or entity_id
        _LOGGER.warning("Agenda %s: %s still does not show %s after a second try", agenda.name, entity_id, label)
        ir.async_create_issue(
            self.hass,
            DOMAIN,
            _issue_id(agenda.entry_id, entity_id),
            is_fixable=False,
            is_persistent=False,
            severity=ir.IssueSeverity.WARNING,
            translation_key="not_applied",
            translation_placeholders={"agenda": agenda.name, "entity": name, "state": label},
        )
        self.hass.bus.async_fire(EVENT_FAILED, self._event_data(entity_id, wanted))
