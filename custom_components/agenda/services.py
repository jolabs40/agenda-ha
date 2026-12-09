"""The actions on the agenda calendars, registered once so they exist even when no agenda is loaded."""

from __future__ import annotations

import voluptuous as vol

from homeassistant.components.calendar import DOMAIN as CALENDAR_DOMAIN
from homeassistant.core import HomeAssistant, SupportsResponse, callback
from homeassistant.helpers import config_validation as cv, service

from .const import DOMAIN


@callback
def async_setup_services(hass: HomeAssistant) -> None:
    def register(
        name: str, schema: dict | None, func: str, supports_response: SupportsResponse = SupportsResponse.NONE
    ) -> None:
        service.async_register_platform_entity_service(
            hass,
            DOMAIN,
            name,
            entity_domain=CALENDAR_DOMAIN,
            func=func,
            schema=schema,
            supports_response=supports_response,
        )

    register("resync", None, "async_resync")
    register(
        "skip_next",
        {vol.Optional("event"): cv.string},
        "async_skip_next",
        supports_response=SupportsResponse.OPTIONAL,
    )
    dates = {vol.Required("event"): cv.string, vol.Required("dates"): vol.All(cv.ensure_list, [cv.date])}
    register("add_dates", dates, "async_add_dates")
    register("remove_dates", dates, "async_remove_dates")
    register("advance", None, "async_advance")
    register("apply_event", {vol.Required("event"): cv.string}, "async_apply_event")
    register("resume", None, "async_resume")
    # entity_id is the target of the action: the thermostat goes by another name
    register("reset_learning", {vol.Optional("climate"): cv.entity_id}, "async_reset_learning")
