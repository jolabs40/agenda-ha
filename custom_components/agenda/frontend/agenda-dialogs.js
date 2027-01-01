// Dialogs: event editor, agenda settings, confirm and prompt. Each one opens in
// the panel's #dialog container and resolves a promise when closed.

const V = new URL(import.meta.url).search;
const {
  DAY,
  DAY_CALENDARS,
  dayOf,
  calendarName,
  esc,
  firstWeekday,
  fmtDay,
  friendlyName,
  areaName,
  isYearly,
  loadHaComponents,
  monthlyLabel,
  setRepeat,
  SWATCHES,
  wall,
  wallDate,
  wallTime,
  weekday,
  weekOrder,
  wm,
} = await import(`./agenda-lib.js${V}`);

const SUN_LIMIT = 720; // minutes of offset, as on the server

/** "HH:MM" plus minutes, wrapped around the day. */
const addMinutes = (hhmm, minutes) => wallTime(wm(`2000-01-01T${hhmm}`) + minutes);
const minutesOf = (hhmm) => wm(`2000-01-01T${hhmm}`) - wm("2000-01-01T00:00");
const kinds = await import(`./agenda-kinds.js${V}`);
export const { DIALOG_STYLES } = await import(`./agenda-dialog-styles.js${V}`);
const { preheatSection, preheatSettings } = await import(`./agenda-preheat.js${V}`);
const { sharedFields } = await import(`./agenda-shared.js${V}`);
const away = await import(`./agenda-absence.js${V}`);
const conds = await import(`./agenda-conditions.js${V}`);
const {
  areEventTimesValid,
  canChangeSunAnchor,
  canUseSunAnchor,
  isHomeAssistantMacApp,
  renderTimeInput,
  shouldDeferWhenRerender,
  timeFieldKey,
} = await import(`./agenda-time-input.js${V}`);
const IS_HOME_ASSISTANT_MAC_APP = isHomeAssistantMacApp(navigator.userAgent, navigator.maxTouchPoints);
const timeInput = (attribute, key, value, required = false) =>
  renderTimeInput({
    isMacApp: IS_HOME_ASSISTANT_MAC_APP,
    attribute,
    key,
    value,
    required,
    escapeHtml: esc,
  });

export class Dialog {
  constructor(host, { title, wide = false }) {
    this.host = host; // the panel's #dialog element
    this.wide = wide;
    this.title = title;
    this.done = new Promise((resolve) => (this._resolve = resolve));
  }

  open(body, footer, headerExtra = "", closeLabel = "Close") {
    const root = document.createElement("div");
    root.className = "dlg-back";
    root.innerHTML = `<div class="dlg ${this.wide ? "wide" : ""}" role="dialog" aria-modal="true">
      <header class="dlg-head"><h2>${esc(this.title)}</h2>${headerExtra}
        <button class="ic" data-close title="${esc(closeLabel)}"><ha-icon icon="mdi:close"></ha-icon></button></header>
      <div class="dlg-body">${body}</div>
      <footer class="dlg-foot">${footer}</footer>
      <div class="dlg-error" role="alert" aria-live="assertive" aria-atomic="true" hidden></div>
    </div>`;
    this.root = root;
    this.host.appendChild(root);
    root.addEventListener("click", (e) => {
      if (e.target === root || e.target.closest("[data-close]")) this.close(null);
    });
    this._key = (e) => {
      if (e.key === "Escape" && this.host.lastElementChild === root) this.close(null);
    };
    window.addEventListener("keydown", this._key);
    requestAnimationFrame(() => root.classList.add("in"));
    return root;
  }

  $(sel) {
    return this.root.querySelector(sel);
  }

  $$(sel) {
    return [...this.root.querySelectorAll(sel)];
  }

  error(message) {
    const box = this.$(".dlg-error");
    box.hidden = !message;
    box.textContent = message || "";
  }

  busy(on) {
    this.$$(".dlg-foot button").forEach((b) => (b.disabled = on));
  }

  async run(fn, T) {
    this.error("");
    this.busy(true);
    try {
      await fn();
    } catch (err) {
      this.error(`${T.error} : ${err?.message || err}`);
      this.busy(false);
    }
  }

  close(value) {
    window.removeEventListener("keydown", this._key);
    this.root?.remove();
    this._resolve(value);
  }
}

export function confirmDialog(host, { title, text, buttons }) {
  const dlg = new Dialog(host, { title });
  const footer = buttons
    .map(
      (b) =>
        `<button class="btn ${b.primary ? "primary" : ""} ${b.danger ? "danger" : ""}" data-value="${esc(b.value)}">${esc(b.label)}</button>`,
    )
    .join("");
  dlg.open(`<p class="dlg-text">${esc(text)}</p>`, `<span class="grow"></span>${footer}`);
  dlg.$$("[data-value]").forEach((b) => b.addEventListener("click", () => dlg.close(b.dataset.value)));
  return dlg.done;
}

/** On a phone, which calendars that are not agendas to show. Resolves with their ids on close. */
export function calendarsDialog(host, { T, calendars, selected }) {
  const dlg = new Dialog(host, { title: T.other_calendars });
  const rows = calendars
    .map(
      (c) =>
        `<label class="tgl xcal-row"><input type="checkbox" value="${esc(c.id)}" ${selected.has(c.id) ? "checked" : ""}><span></span><i class="dot" style="--c:${esc(c.color)}"></i>${esc(c.name)}</label>`,
    )
    .join("");
  dlg.open(
    `<p class="hint">${esc(T.other_calendars_hint)}</p><div class="xcal-list">${rows}</div>`,
    `<span class="grow"></span><button class="btn primary" data-ok>${esc(T.close)}</button>`,
  );
  const picked = () => dlg.$$(".xcal-row input:checked").map((i) => i.value);
  dlg.$("[data-ok]").addEventListener("click", () => dlg.close(picked()));
  // closing by the cross or outside keeps what was ticked as well
  const close = dlg.close.bind(dlg);
  dlg.close = (value) => close(value === null && dlg.root ? picked() : value);
  return dlg.done;
}

export function promptDialog(host, { title, label, value = "", hint = "", ok }) {
  const dlg = new Dialog(host, { title });
  dlg.open(
    `<label class="fld"><span>${esc(label)}</span><input class="inp" data-input value="${esc(value)}" autofocus>${hint ? `<p class="hint">${esc(hint)}</p>` : ""}</label>`,
    `<span class="grow"></span><button class="btn" data-close>${esc(ok.cancel)}</button><button class="btn primary" data-ok>${esc(ok.label)}</button>`,
  );
  const input = dlg.$("[data-input]");
  setTimeout(() => input.focus(), 50);
  const submit = () => input.value.trim() && dlg.close(input.value.trim());
  dlg.$("[data-ok]").addEventListener("click", submit);
  input.addEventListener("keydown", (e) => e.key === "Enter" && submit());
  return dlg.done;
}

/**
 * Start, change or end the absence mode. `absence` is the shared value ({until} or null),
 * `now` the wall minutes in Home Assistant's zone. Resolves with "saved" or null.
 */
export function absenceDialog(host, { T, absence, now, ws }) {
  const dlg = new Dialog(host, { title: T.absence_title });
  // by default, a week later at the next full hour
  const until = absence?.until || wall(Math.ceil((now + 7 * DAY) / 60) * 60);
  const open = Boolean(absence) && !absence.until;
  dlg.open(
    `<p class="hint">${esc(T.absence_hint)}</p>
    <label class="tgl"><input type="checkbox" data-open ${open ? "checked" : ""}><span></span>${esc(T.absence_open)}</label>
    <label class="fld" data-until-row ${open ? "hidden" : ""}><span>${esc(T.absence_until)}</span>
      <input type="datetime-local" class="inp" step="300" data-until value="${esc(until)}"></label>`,
    `${absence ? `<button class="btn danger flat" data-stop>${esc(T.absence_stop)}</button>` : ""}
    <span class="grow"></span>
    <button class="btn" data-close>${esc(T.cancel)}</button>
    <button class="btn primary" data-start>${esc(absence ? T.save : T.absence_start)}</button>`,
    "",
    T.close,
  );
  const openBox = dlg.$("[data-open]");
  openBox.addEventListener("change", () => (dlg.$("[data-until-row]").hidden = openBox.checked));
  dlg.$("[data-start]").addEventListener("click", () =>
    dlg.run(async () => {
      const value = dlg.$("[data-until]").value.slice(0, 16);
      if (!openBox.checked && (!value || wm(value) <= now)) throw new Error(T.absence_until);
      await ws({ type: "agenda/absence/set", active: true, until: openBox.checked ? null : value });
      dlg.close("saved");
    }, T),
  );
  dlg.$("[data-stop]")?.addEventListener("click", () =>
    dlg.run(async () => {
      await ws({ type: "agenda/absence/set", active: false });
      dlg.close("saved");
    }, T),
  );
  return dlg.done;
}

/** Pick the days of the same week to copy `day` to. Resolves with their wall minutes, or null. */
export function copyDayDialog(host, { T, day, firstDay }) {
  const lang = T._lang;
  const dlg = new Dialog(host, { title: T.copy_day_title(fmtDay(day, lang, { weekday: "long", day: "numeric" })) });
  const days = Array.from({ length: 7 }, (_, i) => firstDay + i * DAY);
  dlg.open(
    `<p class="hint">${esc(T.copy_day_hint)}</p>
    <div class="fld"><span>${esc(T.copy_to)}</span><div class="days">${days
      .map(
        (d) =>
          `<button class="day" data-target="${d}" ${d === day ? "disabled" : ""} title="${esc(fmtDay(d, lang, { weekday: "long", day: "numeric" }))}">${esc(T.weekdays_short[weekday(d)])}</button>`,
      )
      .join("")}</div></div>`,
    `<span class="grow"></span><button class="btn" data-close>${esc(T.cancel)}</button>
    <button class="btn primary" data-copy disabled>${esc(T.copy)}</button>`,
    "",
    T.close,
  );
  const picked = new Set();
  dlg.$$("[data-target]").forEach((b) =>
    b.addEventListener("click", () => {
      const d = Number(b.dataset.target);
      if (picked.has(d)) picked.delete(d);
      else picked.add(d);
      b.classList.toggle("on", picked.has(d));
      dlg.$("[data-copy]").disabled = !picked.size;
    }),
  );
  dlg.$("[data-copy]").addEventListener("click", () => dlg.close([...picked].sort((a, b) => a - b)));
  return dlg.done;
}

async function actionEditor(container, hass, value, onChange, T) {
  const ok = await loadHaComponents();
  container.innerHTML = "";
  if (ok) {
    const sel = document.createElement("ha-selector");
    sel.hass = hass;
    sel.selector = { action: {} };
    sel.value = value || [];
    sel.addEventListener("value-changed", (e) => {
      e.stopPropagation();
      // HA's editor shows what it is given: left alone, it falls back to the old actions
      sel.value = e.detail.value || [];
      onChange(sel.value);
    });
    container.appendChild(sel);
    // the labels of this editor come with HA's settings pages
    hass.loadFragmentTranslation?.("config");
    return (h) => (sel.hass = h);
  }
  const area = document.createElement("textarea");
  area.className = "inp code";
  area.rows = 6;
  area.placeholder = T.yaml_hint;
  area.value = value?.length ? JSON.stringify(value, null, 2) : "";
  area.addEventListener("change", () => {
    try {
      onChange(area.value.trim() ? JSON.parse(area.value) : []);
      area.classList.remove("bad");
    } catch (_e) {
      area.classList.add("bad");
    }
  });
  container.appendChild(area);
  return () => {};
}

/**
 * opts: { hass, T, agenda, agendas, event, occurrence, ws }
 *  - event: the event to edit (a copy), or a draft without id
 *  - occurrence: the occurrence clicked, if the event repeats
 * Resolves with "saved", "deleted" or null.
 */
export function eventEditor(host, opts) {
  const { T } = opts;
  let hass = opts.hass;
  let agenda = opts.agenda;
  const isNew = !opts.event.id;
  // another agenda chosen for an event that has one: Save moves it there
  const source = opts.agenda;
  const moved = () => !isNew && agenda.entry_id !== source.entry_id;
  const ev = structuredClone(opts.event);
  ev.repeat = {
    freq: "none",
    interval: 1,
    weekdays: [],
    until: null,
    exclude: [],
    include: [],
    holidays: "ignore",
    calendars: [],
    calendar_mode: "exclude",
    calendar_match: "any",
    period: "always",
    monthly: "day",
    weeks: "all",
    ...(ev.repeat || {}),
  };
  // two lists here; stored as calendars, plus except_calendars when both are used
  const r0 = ev.repeat;
  const calTexts = { ...(r0.calendar_texts || {}) };
  const cal =
    r0.calendar_mode === "only"
      ? {
          only: [...r0.calendars],
          only_match: r0.calendar_match,
          except: [...(r0.except_calendars || [])],
          except_match: r0.except_match || "any",
        }
      : {
          only: [],
          only_match: "any",
          except: [...new Set([...r0.calendars, ...(r0.except_calendars || [])])],
          except_match: r0.calendar_match,
        };
  ev.start_actions = ev.start_actions || [];
  ev.end_actions = ev.end_actions || [];
  // actions run as scripts with full rights: the server takes them from admins only
  const admin = Boolean(hass.user?.is_admin);
  ev.start_sun = ev.start_sun || null;
  ev.end_sun = ev.end_sun || null;
  ev.conditions = conds.formConditions(ev.conditions);
  // sunrise and sunset of the dates shown, from the server
  const sunTimes = new Map();
  const sunAllowed = () => !ev.all_day && st.scope === "series";
  const anchorOf = (which) => (sunAllowed() ? ev[`${which}_sun`] : null);
  const loadSun = (day) => {
    if (!day || sunTimes.has(day)) return;
    sunTimes.set(day, null);
    opts
      .ws({ type: "agenda/sun", date: day })
      .then((times) => {
        sunTimes.set(day, times);
        sections.when();
      })
      .catch(() => {});
  };
  /** Time of a bound on the form's date: the sun time plus its offset, or the typed time. */
  const timeOf = (which) => {
    const f = F();
    const typed = which === "start" ? f.t1 : f.t2;
    const anchor = anchorOf(which);
    const sun = anchor && sunTimes.get(f.date)?.[anchor.event];
    if (!sun) return typed;
    let time = addMinutes(sun, Number(anchor.offset) || 0);
    if (anchor.not_before && time < anchor.not_before) time = anchor.not_before;
    if (anchor.not_after && time > anchor.not_after) time = anchor.not_after;
    return time;
  };
  const occ = opts.occurrence && ev.repeat.freq !== "none" ? opts.occurrence : null;
  const st = { scope: "series" };

  // input fields: date, times (or dates for an all-day event)
  const s = wm(ev.start);
  const e = wm(ev.end);
  // days from the start to the end; 0 leaves it to the times: the same day, or the next one
  const spanOf = (from, to) => {
    const days = (dayOf(to) - dayOf(from)) / DAY;
    return ev.all_day || days === (wallTime(to) <= wallTime(from) ? 1 : 0) ? 0 : days;
  };
  const form = {
    date: wallDate(s),
    t1: wallTime(s),
    t2: wallTime(e),
    d1: wallDate(s),
    d2: wallDate(e - (ev.all_day ? DAY : 0)),
    span: spanOf(s, e),
  };
  const occForm = occ
    ? {
        date: occ.day,
        t1: wallTime(wm(occ.start)),
        t2: wallTime(wm(occ.end)),
        d1: occ.day,
        d2: wallDate(wm(occ.end) - DAY),
        span: spanOf(wm(occ.start), wm(occ.end)),
      }
    : null;
  const F = () => (st.scope === "once" && occForm ? occForm : form);
  const endDays = () => Math.max(F().span, timeOf("end") <= timeOf("start") ? 1 : 0);

  const dlg = new Dialog(host, { title: isNew ? T.create_event : T.edit_event, wide: true });
  const agendaChip = () =>
    `<span class="dlg-agenda"><span class="dot" style="--c:${esc(agenda.settings.color)}"></span>${esc(agenda.name)}</span>`;

  const scopeBar = occ
    ? `<div class="scope">
        <span>${esc(T.occurrence_of)} ${esc(fmtDay(wm(occ.day), T._lang, { weekday: "long", day: "numeric", month: "long" }))}</span>
        <div class="seg-btn" data-scope-bar>
          <button data-scope="series" class="on">${esc(T.scope_series)}</button>
          <button data-scope="once">${esc(T.scope_once)}</button>
        </div>
      </div>`
    : "";

  const agendaSelect =
    opts.agendas.length > 1
      ? `<label class="fld"><span>Agenda</span><select class="inp" data-agenda>${opts.agendas
          .map(
            (a) =>
              `<option value="${esc(a.entry_id)}" ${a.entry_id === agenda.entry_id ? "selected" : ""}>${esc(a.name)}</option>`,
          )
          .join("")}</select><p class="hint" data-move-hint hidden>${esc(T.move_hint)}</p></label>`
      : "";

  const body = `${scopeBar}${agendaSelect}
    <section data-sec="state"></section>
    <label class="fld"><span>${esc(T.name)}</span><input class="inp" data-f="name" value="${esc(ev.name || "")}" placeholder="${esc(T.name_hint)}"></label>
    <section data-sec="when"></section>
    <section data-sec="repeat"></section>
    <details class="more" data-sec-wrap="exceptions"><summary>${esc(T.exceptions)}<span data-count></span></summary><div data-sec="exceptions"></div></details>
    <details class="more" ${ev.conditions.length ? "open" : ""}><summary>${esc(T.conditions)}<span data-ccount></span></summary><div data-sec="conditions"></div></details>
    <details class="more"><summary>${esc(T.look)}</summary>
      <div class="look">
        <div class="fld"><span>${esc(T.color)}</span><div class="swatches" data-swatches></div></div>
        <div class="fld"><span>${esc(T.icon)}</span><div class="swatches" data-icon></div></div>
      </div>
    </details>
    ${
      admin
        ? `<details class="more" ${ev.start_actions.length || ev.end_actions.length ? "open" : ""}><summary>${esc(T.start_actions)} / ${esc(T.end_actions)}<span data-acount></span></summary>
      <p class="hint">${esc(T.actions_hint)}</p>
      <h4>${esc(T.start_actions)}</h4><div data-actions="start_actions"></div>
      <h4>${esc(T.end_actions)}</h4><div data-actions="end_actions"></div>
    </details>`
        : ""
    }
    <details class="more" ${ev.note ? "open" : ""}><summary>${esc(T.note)}</summary>
      <textarea class="inp" rows="2" data-f="note">${esc(ev.note || "")}</textarea></details>
    <label class="tgl"><input type="checkbox" data-f="enabled" ${ev.enabled === false ? "" : "checked"}><span></span>${esc(T.enabled_event)}</label>`;

  // the state of the form, saved or not, ahead of the schedule until this occurrence ends
  const canApply = !isNew && agenda.enabled && kinds.hasStates(agenda) && (agenda.settings.entities || []).length > 0;
  const footer = `${isNew ? "" : `<button class="btn danger flat" data-del>${esc(T.delete)}</button><button class="btn flat" data-dup>${esc(T.duplicate)}</button>`}
    ${canApply ? `<button class="btn flat" data-apply-now>${esc(T.apply_now)}</button>` : ""}
    <span class="grow"></span>
    <button class="btn" data-close>${esc(T.cancel)}</button>
    <button class="btn primary" data-save>${esc(T.save)}</button>`;

  dlg.open(body, footer, agendaChip(), T.close);
  const clearTimeError = () => {
    const message = dlg.$(".dlg-error").textContent;
    if (message === T.time_format || message === `${T.error} : ${T.time_format}`) dlg.error("");
  };

  const calendars = () =>
    Object.values(hass.states)
      .filter((x) => x.entity_id.startsWith("calendar."))
      .sort((a, b) => friendlyName(hass, a.entity_id).localeCompare(friendlyName(hass, b.entity_id)));

  // sections re-render independently
  let whenRefreshPending = false;
  let whenPointerDown = false;
  let whenRendering = false;
  let whenAgain = false;
  const sections = {
    state() {
      const sec = dlg.$('[data-sec="state"]');
      sections.icon();
      if (!kinds.hasStates(agenda)) {
        sec.innerHTML = "";
        return;
      }
      const title = kinds.kindOf(agenda) === "climate" ? T.setpoint : T.state;
      sec.innerHTML = `<div class="fld"><span>${esc(title)}</span>${kinds.statePicker(hass, agenda, ev.state, T, { allowNone: true, noneLabel: T.no_state })}</div>`;
      kinds.bindState(sec, {
        hass,
        agenda,
        T,
        get: () => ev.state,
        set: (v) => (ev.state = v),
        rerender: sections.state,
      });
    },
    when() {
      // Chrome blurs a focused date or time field while innerHTML removes it, and its change lands back here
      if (whenRendering) {
        whenAgain = true;
        return;
      }
      const sec = dlg.$('[data-sec="when"]');
      const root = sec.getRootNode();
      if (
        shouldDeferWhenRerender(
          IS_HOME_ASSISTANT_MAC_APP,
          sec,
          root.activeElement || document.activeElement,
          whenPointerDown,
        )
      ) {
        whenRefreshPending = true;
        return;
      }
      whenRefreshPending = false;
      const f = F();
      const repeating = st.scope === "series" && ev.repeat.freq !== "none";
      if (anchorOf("start") || anchorOf("end")) loadSun(f.date);
      const nextDay = !ev.all_day && endDays() === 1;
      const bound = (which, label) => {
        const anchor = anchorOf(which);
        const key = timeFieldKey(which);
        const choice = sunAllowed()
          ? `<select class="inp" data-anchor="${which}">${["fixed", "sunrise", "sunset"]
              .map(
                (k) =>
                  `<option value="${k}" ${(anchor ? anchor.event : "fixed") === k ? "selected" : ""}>${esc(k === "fixed" ? T.time_fixed : T[k])}</option>`,
              )
              .join("")}</select>`
          : "";
        const input = anchor
          ? `<input type="number" class="inp num" step="5" min="${-SUN_LIMIT}" max="${SUN_LIMIT}" data-offset="${which}" value="${Number(anchor.offset) || 0}" title="${esc(T.offset_min)}">`
          : timeInput("w", key, f[key], true);
        const info = anchor
          ? `<small class="hint">${esc(T.sun_on(timeOf(which), fmtDay(wm(f.date), T._lang, { day: "numeric", month: "short" })))}</small>`
          : "";
        // optional clock bounds of the sun time
        const limits = anchor
          ? `<div class="sunlim">${["not_before", "not_after"]
              .map(
                (k) => `<label><span>${esc(T[k])}</span>${timeInput("lim", `${which}:${k}`, anchor[k] || "")}</label>`,
              )
              .join("")}</div>`
          : "";
        return `<div class="fld sm bound"><span>${label}</span><div class="row tight">${choice}${input}</div>${info}${limits}</div>`;
      };
      const html = `<div class="fld"><span>${esc(T.when)}</span>
        <label class="tgl"><input type="checkbox" data-allday ${ev.all_day ? "checked" : ""}><span></span>${esc(T.all_day)}</label>
        ${
          ev.all_day
            ? `<div class="row"><label class="fld sm"><span>${esc(repeating ? T.from_date : T.start)}</span><input type="date" class="inp" data-w="d1" value="${f.d1}"></label>
               <label class="fld sm"><span>${esc(T.end)}</span><input type="date" class="inp" data-w="d2" value="${f.d2}"></label></div>`
            : `<div class="row"><label class="fld sm date"><span>${esc(repeating ? T.from_date : T.date)}</span><input type="date" class="inp" data-w="date" value="${f.date}"></label>
               <label class="fld sm date"><span>${esc(repeating ? T.first_end : T.end_date)}</span><input type="date" class="inp" data-end-date min="${f.date}" value="${wallDate(wm(f.date) + endDays() * DAY)}"></label></div>
               <div class="row bounds">${bound("start", esc(T.start))}
               ${bound("end", `${esc(T.end)}${nextDay ? ` <em>(${esc(T.next_day)})</em>` : ""}`)}</div>`
        }</div>`;
      whenRendering = true;
      try {
        sec.innerHTML = html;
      } finally {
        whenRendering = false;
      }
      if (whenAgain) {
        // the field it came from is gone: show what it changed
        whenAgain = false;
        queueMicrotask(sections.when);
      }
      sec.querySelector("[data-allday]").addEventListener("change", (x) => {
        ev.all_day = x.target.checked;
        sections.when();
      });
      sec.querySelectorAll("[data-w]").forEach((inp) =>
        inp.addEventListener("change", () => {
          F()[inp.dataset.w] = inp.value;
          if (inp.dataset.w === "date" && st.scope === "series" && ["weekly", "monthly"].includes(ev.repeat.freq))
            sections.repeat();
          if (inp.hasAttribute("data-time") && IS_HOME_ASSISTANT_MAC_APP) {
            whenRefreshPending = true;
            if (inp.checkValidity()) clearTimeError();
          } else sections.when();
        }),
      );
      sec.querySelector("[data-end-date]")?.addEventListener("change", (x) => {
        F().span = x.target.value ? Math.max(0, (wm(x.target.value) - wm(F().date)) / DAY) : 0;
        sections.when();
      });
      sec.querySelectorAll("[data-anchor]").forEach((sel) =>
        sel.addEventListener("change", () => {
          const which = sel.dataset.anchor;
          const key = timeFieldKey(which);
          const old = ev[`${which}_sun`];
          if (old && IS_HOME_ASSISTANT_MAC_APP) {
            const limitInputs = [...sec.querySelectorAll("[data-lim]")].filter((input) =>
              input.dataset.lim.startsWith(`${which}:`),
            );
            const bounds = limitInputs.map((input) => input.value);
            if (!canChangeSunAnchor(true, bounds)) {
              const invalidLimit = limitInputs.find((input) => !input.checkValidity());
              sel.value = old.event;
              invalidLimit?.focus();
              dlg.error(T.time_format);
              return;
            }
          }
          if (IS_HOME_ASSISTANT_MAC_APP && !old && sel.value !== "fixed") {
            const timeField = sec.querySelector(`[data-w="${key}"]`);
            if (!canUseSunAnchor(true, timeField?.value)) {
              sel.value = "fixed";
              timeField?.focus();
              dlg.error(T.time_format);
              return;
            }
          }
          // the time of day shown stays the same: the offset, or the typed time, follows it
          const shown = timeOf(which);
          if (sel.value === "fixed") {
            if (shown) F()[which === "start" ? "t1" : "t2"] = shown;
            ev[`${which}_sun`] = null;
          } else {
            const sun = sunTimes.get(F().date)?.[sel.value];
            let offset = old ? old.offset : 0;
            if (sun && shown) {
              offset = Math.round((minutesOf(shown) - minutesOf(sun)) / 5) * 5;
              offset = Math.max(-SUN_LIMIT, Math.min(SUN_LIMIT, offset));
            }
            ev[`${which}_sun`] = { ...(old || {}), event: sel.value, offset };
          }
          sections.when();
        }),
      );
      sec.querySelectorAll("[data-lim]").forEach((inp) =>
        inp.addEventListener("change", () => {
          const [which, key] = inp.dataset.lim.split(":");
          const anchor = ev[`${which}_sun`];
          if (inp.value) anchor[key] = inp.value;
          else delete anchor[key];
          if (IS_HOME_ASSISTANT_MAC_APP) {
            whenRefreshPending = true;
            if (inp.checkValidity()) clearTimeError();
          } else sections.when();
        }),
      );
      sec.querySelectorAll("[data-offset]").forEach((inp) =>
        inp.addEventListener("change", () => {
          const value = Math.max(-SUN_LIMIT, Math.min(SUN_LIMIT, Math.round(Number(inp.value) || 0)));
          ev[`${inp.dataset.offset}_sun`].offset = value;
          sections.when();
        }),
      );
    },
    repeat() {
      const sec = dlg.$('[data-sec="repeat"]');
      if (st.scope === "once") {
        sec.innerHTML = "";
        return;
      }
      const r = ev.repeat;
      const freq = isYearly(r) ? "yearly" : r.freq;
      const unit = { daily: T.days_unit, weekly: T.weeks_unit, monthly: T.months_unit, yearly: T.years_unit }[freq];
      const curDay = weekday(wm(form.date));
      const wds = r.weekdays.length ? r.weekdays : [curDay];
      sec.innerHTML = `<div class="fld"><span>${esc(T.repeat)}</span>
        <div class="row">
          <select class="inp" data-r="freq">
            ${["none", "daily", "weekly", "monthly", "yearly"].map((f) => `<option value="${f}" ${freq === f ? "selected" : ""}>${esc({ none: T.once, daily: T.daily, weekly: T.weekly, monthly: T.monthly, yearly: T.yearly }[f])}</option>`).join("")}
          </select>
          ${r.freq !== "none" ? `<label class="inline">${esc(r.freq === "weekly" ? T.every_f : T.every)} <input type="number" min="1" max="${freq === "yearly" ? 30 : 99}" class="inp num" data-r="interval" value="${freq === "yearly" ? r.interval / 12 : r.interval || 1}"> ${esc(unit)}</label>` : ""}
        </div>
        ${
          r.freq === "weekly"
            ? `<div class="days">${weekOrder([0, 1, 2, 3, 4, 5, 6], firstWeekday(hass))
                .map(
                  (i) =>
                    `<button class="day ${wds.includes(i) ? "on" : ""}" data-wd="${i}" title="${esc(T.weekdays_long[i])}">${esc(T.weekdays_short[i])}</button>`,
                )
                .join("")}</div>`
            : ""
        }
        ${
          r.freq !== "none"
            ? `<div class="row pairs">
                <label class="fld sm"><span>${esc(T.until)}</span><div class="clearable"><input type="date" class="inp" data-r="until" value="${r.until || ""}">
                  <button type="button" class="ic" data-no-until ${r.until ? "" : "hidden"} title="${esc(T.no_until)}" aria-label="${esc(T.no_until)}"><ha-icon icon="mdi:close"></ha-icon></button></div></label>
                <label class="fld sm"><span>${esc(T.holidays)}</span><select class="inp" data-r="holidays">
                  ${["ignore", "exclude", "only"].map((h) => `<option value="${h}" ${r.holidays === h ? "selected" : ""}>${esc(T[`holidays_${h}`])}</option>`).join("")}
                </select></label>
                ${
                  opts.shared?.school_calendar || r.period !== "always"
                    ? `<label class="fld sm"><span>${esc(T.period)}</span><select class="inp" data-r="period">
                  ${["always", "school", "vacation"].map((p) => `<option value="${p}" ${r.period === p ? "selected" : ""}>${esc(T.periods[p])}</option>`).join("")}
                </select></label>`
                    : ""
                }
                ${
                  r.freq === "monthly"
                    ? `<label class="fld sm"><span>${esc(freq === "yearly" ? T.yearly_on(fmtDay(wm(form.date), T._lang, { month: "long" })) : T.monthly_on)}</span><select class="inp" data-r="monthly">
                  ${["day", "weekday", "last_weekday"].map((m) => `<option value="${m}" ${r.monthly === m ? "selected" : ""}>${esc(monthlyLabel(wm(form.date), m, T))}</option>`).join("")}
                </select></label>`
                    : ""
                }
                ${
                  ["daily", "weekly"].includes(r.freq)
                    ? `<label class="fld sm"><span>${esc(T.weeks)}</span><select class="inp" data-r="weeks">
                  ${["all", "even", "odd"].map((w) => `<option value="${w}" ${r.weeks === w ? "selected" : ""}>${esc(T.weeks_modes[w])}</option>`).join("")}
                </select></label>`
                    : ""
                }</div>`
            : ""
        }</div>`;
      // the date picker of some tablets cannot empty the field
      const noUntil = sec.querySelector("[data-no-until]");
      noUntil?.addEventListener("click", () => {
        const inp = sec.querySelector('[data-r="until"]');
        inp.value = "";
        inp.dispatchEvent(new Event("change", { bubbles: true }));
      });
      sec.querySelectorAll("[data-r]").forEach((inp) =>
        inp.addEventListener("change", () => {
          const k = inp.dataset.r;
          setRepeat(r, k, inp.value);
          if (k === "until") noUntil.hidden = !r.until;
          if (k === "freq") {
            if (r.freq === "weekly" && !r.weekdays.length) r.weekdays = [curDay];
            sections.repeat();
            sections.when();
            sections.exceptions();
          }
        }),
      );
      sec.querySelectorAll("[data-wd]").forEach((b) =>
        b.addEventListener("click", () => {
          const i = Number(b.dataset.wd);
          const set = new Set(r.weekdays.length ? r.weekdays : [curDay]);
          if (set.has(i)) set.delete(i);
          else set.add(i);
          if (!set.size) set.add(i);
          r.weekdays = [...set].sort();
          sections.repeat();
        }),
      );
    },
    exceptions() {
      const sec = dlg.$('[data-sec="exceptions"]');
      const wrap = dlg.$('[data-sec-wrap="exceptions"]');
      // an event that does not repeat keeps the days added to it, by hand or by add_dates
      const single = ev.repeat.freq === "none";
      wrap.hidden = st.scope === "once";
      const r = ev.repeat;
      const list = (key) =>
        (r[key] || [])
          .map(
            (d) =>
              `<span class="pill">${esc(fmtDay(wm(d), T._lang, { weekday: "short", day: "numeric", month: "short", year: "numeric" }))}<button data-rm="${key}:${d}">×</button></span>`,
          )
          .join("");
      const taken = [...cal.only, ...cal.except];
      // the public holidays and the weekend come first, as calendars of their own
      const free = [...DAY_CALENDARS.map((id) => ({ entity_id: id })), ...calendars()].filter(
        (c) => !taken.includes(c.entity_id),
      );
      // optional text the calendar's events must contain (in their title or description)
      const textInput = (id) =>
        DAY_CALENDARS.includes(id)
          ? ""
          : `<input class="inp pill-text" data-cal-text="${esc(id)}" placeholder="${esc(T.containing)}" title="${esc(T.containing_hint)}" value="${esc(calTexts[id] || "")}">`;
      const side = (key) => `<div class="calside">
          <span class="sub">${esc(key === "only" ? T.calendar_only : T.calendar_exclude)}</span>
          <div class="pills">${cal[key]
            .map(
              (id) =>
                `<span class="pill">${esc(calendarName(hass, id, T))}${textInput(id)}<button data-rm-cal="${key}:${esc(id)}">×</button></span>`,
            )
            .join("")}
            ${free.length ? `<select class="inp" data-cal="${key}"><option value="">${esc(T.add_calendar)}</option>${free.map((c) => `<option value="${esc(c.entity_id)}">${esc(calendarName(hass, c.entity_id, T))}</option>`).join("")}</select>` : ""}
          </div>
          ${cal[key].length > 1 ? `<select class="inp" data-cal-match="${key}">${["any", "all"].map((m) => `<option value="${m}" ${cal[`${key}_match`] === m ? "selected" : ""}>${esc(T[`calendar_${m}`])}</option>`).join("")}</select>` : ""}
        </div>`;
      sec.innerHTML =
        (single ? ["include"] : ["exclude", "include"])
          .map(
            (key) => `<div class="fld"><span>${esc(key === "exclude" ? T.excluded : T.included)}</span>
            <div class="pills">${list(key)}<span class="add"><input type="date" class="inp" data-add-date="${key}"><button class="btn flat" data-add="${key}">${esc(T.add)}</button></span></div></div>`,
          )
          .join("") +
        `<div class="fld" ${single ? "hidden" : ""}><span>${esc(T.calendar_condition)}</span><p class="hint">${esc(T.calendar_hint)}</p>
          ${side("only")}${side("except")}
          </div>`;
      const n = (r.include || []).length + (single ? 0 : (r.exclude || []).length + taken.length);
      dlg.$("[data-count]").textContent = n ? ` · ${n}` : "";
      sec.querySelectorAll("[data-rm]").forEach((b) =>
        b.addEventListener("click", () => {
          const [key, d] = b.dataset.rm.split(":");
          r[key] = r[key].filter((x) => x !== d);
          sections.exceptions();
        }),
      );
      sec.querySelectorAll("[data-add]").forEach((b) =>
        b.addEventListener("click", () => {
          const key = b.dataset.add;
          const v = sec.querySelector(`[data-add-date="${key}"]`).value;
          if (v && !r[key].includes(v)) r[key] = [...r[key], v].sort();
          sections.exceptions();
        }),
      );
      sec.querySelectorAll("[data-cal]").forEach((s) =>
        s.addEventListener("change", () => {
          if (s.value) cal[s.dataset.cal] = [...cal[s.dataset.cal], s.value];
          sections.exceptions();
        }),
      );
      sec.querySelectorAll("[data-rm-cal]").forEach((b) =>
        b.addEventListener("click", () => {
          const at = b.dataset.rmCal.indexOf(":");
          const key = b.dataset.rmCal.slice(0, at);
          cal[key] = cal[key].filter((id) => id !== b.dataset.rmCal.slice(at + 1));
          delete calTexts[b.dataset.rmCal.slice(at + 1)];
          sections.exceptions();
        }),
      );
      sec.querySelectorAll("[data-cal-text]").forEach((inp) =>
        inp.addEventListener("change", () => {
          const text = inp.value.trim();
          if (text) calTexts[inp.dataset.calText] = text;
          else delete calTexts[inp.dataset.calText];
        }),
      );
      sec
        .querySelectorAll("[data-cal-match]")
        .forEach((s) => s.addEventListener("change", () => (cal[`${s.dataset.calMatch}_match`] = s.value)));
    },
    conditions() {
      // those of the agenda come on top: said here, as they leave the event aside too
      const own = agenda.settings.conditions?.length || 0;
      const note = own ? `<p class="hint" data-agenda-conds>${esc(T.agenda_conditions_note(own))}</p>` : "";
      conds.conditionsEditor(dlg.$('[data-sec="conditions"]'), {
        hass,
        T,
        model: ev,
        hint: `<p class="hint">${esc(T.conditions_hint)}</p>${note}`,
        onRender: (n) => (dlg.$("[data-ccount]").textContent = n ? ` · ${n}` : ""),
      });
    },
    icon: () => kinds.iconPicker(dlg.$("[data-icon]"), ev, agenda, T),
    swatches() {
      const box = dlg.$("[data-swatches]");
      const auto = !ev.color;
      box.innerHTML = `<button class="swatch auto ${auto ? "on" : ""}" data-color="">${esc(T.auto)}</button>${SWATCHES.map(
        (c) =>
          `<button class="swatch ${ev.color === c ? "on" : ""}" data-color="${esc(c)}" style="--c:${esc(c)}"></button>`,
      ).join("")}<input type="color" class="swatch-input" data-color-input value="${esc(ev.color || "#ef6c00")}">`;
      box.querySelectorAll("[data-color]").forEach((b) =>
        b.addEventListener("click", () => {
          ev.color = b.dataset.color || null;
          sections.swatches();
        }),
      );
      box.querySelector("[data-color-input]").addEventListener("change", (x) => {
        ev.color = x.target.value;
        sections.swatches();
      });
    },
  };

  const renderAll = () => Object.values(sections).forEach((fn) => fn());
  renderAll();
  const whenSection = dlg.$('[data-sec="when"]');
  whenSection.addEventListener("pointerdown", () => (whenPointerDown = true));
  const refreshAfterPointer = () => {
    if (!whenPointerDown) return;
    whenPointerDown = false;
    requestAnimationFrame(() => {
      const root = whenSection.getRootNode();
      const activeElement = root.activeElement || document.activeElement;
      if (
        whenRefreshPending &&
        dlg.root?.contains(whenSection) &&
        !shouldDeferWhenRerender(IS_HOME_ASSISTANT_MAC_APP, whenSection, activeElement)
      )
        sections.when();
    });
  };
  window.addEventListener("pointerup", refreshAfterPointer);
  window.addEventListener("pointercancel", refreshAfterPointer);
  dlg.done.then(() => {
    window.removeEventListener("pointerup", refreshAfterPointer);
    window.removeEventListener("pointercancel", refreshAfterPointer);
  });
  whenSection.addEventListener("focusout", () => {
    requestAnimationFrame(() => {
      if (whenPointerDown) return;
      const root = whenSection.getRootNode();
      const activeElement = root.activeElement || document.activeElement;
      const stillInWhenSection = whenSection.contains(activeElement);
      if (whenRefreshPending && dlg.root?.contains(whenSection) && !stillInWhenSection) sections.when();
    });
  });

  dlg.$$("[data-f]").forEach((inp) =>
    inp.addEventListener(inp.type === "checkbox" ? "change" : "input", () => {
      ev[inp.dataset.f] = inp.type === "checkbox" ? inp.checked : inp.value;
    }),
  );
  // the states left in the agendas chosen before, for a return to them
  const left = new Map();
  dlg.$("[data-agenda]")?.addEventListener("change", (x) => {
    left.set(agenda.entry_id, ev.state);
    agenda = opts.agendas.find((a) => a.entry_id === x.target.value);
    dlg.$(".dlg-agenda").outerHTML = agendaChip();
    if (isNew) ev.state = kinds.hasStates(agenda) ? kinds.draftState(hass, agenda) : null;
    else if (left.has(agenda.entry_id)) ev.state = left.get(agenda.entry_id);
    else ev.state = kinds.carriedState(hass, agenda, ev.state);
    dlg.$("[data-move-hint]").hidden = !moved();
    if (applyNow) applyNow.hidden = moved();
    sections.state();
    sections.conditions();
  });
  dlg.$("[data-scope-bar]")?.addEventListener("click", (x) => {
    const b = x.target.closest("[data-scope]");
    if (!b) return;
    st.scope = b.dataset.scope;
    dlg.$$("[data-scope]").forEach((y) => y.classList.toggle("on", y === b));
    renderAll();
  });

  const updaters = [];
  for (const key of admin ? ["start_actions", "end_actions"] : []) {
    actionEditor(
      dlg.$(`[data-actions="${key}"]`),
      hass,
      ev[key],
      (v) => {
        ev[key] = v;
        const n = ev.start_actions.length + ev.end_actions.length;
        dlg.$("[data-acount]").textContent = n ? ` · ${n}` : "";
      },
      T,
    ).then((u) => updaters.push(u));
  }
  const n0 = ev.start_actions.length + ev.end_actions.length;
  if (admin) dlg.$("[data-acount]").textContent = n0 ? ` · ${n0}` : "";

  const build = () => {
    const f = F();
    if (IS_HOME_ASSISTANT_MAC_APP) {
      const invalidTime = dlg.$$("input[data-time]").find((input) => !input.checkValidity());
      if (invalidTime) {
        invalidTime.focus();
        throw new Error(T.time_format);
      }
      const sunBounds = sunAllowed()
        ? ["start", "end"].flatMap((which) => {
            const anchor = ev[`${which}_sun`];
            return anchor ? [anchor.not_before, anchor.not_after] : [];
          })
        : [];
      const validTimes = areEventTimesValid({
        isMacApp: true,
        allDay: ev.all_day,
        start: f.t1,
        end: f.t2,
        sunBounds,
      });
      if (!validTimes) throw new Error(T.time_format);
    }
    const out = structuredClone(ev);
    if (out.all_day) {
      out.start = f.d1;
      out.end = wallDate(wm(f.d2 < f.d1 ? f.d1 : f.d2) + DAY);
    } else {
      // with a sun anchor the stored time is the one of the first day, kept as a fallback
      const t1 = timeOf("start");
      const t2 = timeOf("end");
      out.start = `${f.date}T${t1}`;
      out.end = `${wallDate(wm(f.date) + endDays() * DAY)}T${t2}`;
    }
    if (!sunAllowed()) {
      out.start_sun = null;
      out.end_sun = null;
    }
    conds.putConditions(out, ev);
    if (out.repeat.freq === "weekly" && !out.repeat.weekdays.length) out.repeat.weekdays = [weekday(wm(out.start))];
    if (out.repeat.freq !== "weekly") out.repeat.weekdays = [];
    if (out.repeat.freq !== "monthly") out.repeat.monthly = "day";
    if (!["daily", "weekly"].includes(out.repeat.freq)) out.repeat.weeks = "all";
    // the second list is written only when both are used, so older versions can still read the event
    const match = (key) => (cal[key].length > 1 ? cal[`${key}_match`] : "any");
    delete out.repeat.except_calendars;
    delete out.repeat.except_match;
    const texts = Object.fromEntries(
      Object.entries(calTexts).filter(([id, text]) => text && [...cal.only, ...cal.except].includes(id)),
    );
    if (Object.keys(texts).length) out.repeat.calendar_texts = texts;
    else delete out.repeat.calendar_texts;
    if (cal.only.length) {
      Object.assign(out.repeat, { calendars: cal.only, calendar_mode: "only", calendar_match: match("only") });
      if (cal.except.length) Object.assign(out.repeat, { except_calendars: cal.except, except_match: match("except") });
    } else {
      Object.assign(out.repeat, { calendars: cal.except, calendar_mode: "exclude", calendar_match: match("except") });
    }
    out.name = (out.name || "").trim();
    out.icon = (out.icon || "").trim() || null;
    return out;
  };

  dlg.$("[data-save]").addEventListener("click", () =>
    dlg.run(async () => {
      const out = build();
      const once = occ && st.scope === "once";
      if (moved()) {
        await opts.ws({
          type: "agenda/event/move",
          entry_id: source.entry_id,
          event_id: ev.id,
          target: agenda.entry_id,
          event: out,
          ...(once ? { day: occ.day } : {}),
        });
      } else if (once) {
        const { id, ...rest } = out;
        rest.repeat = { freq: "none" };
        await opts.ws({
          type: "agenda/event/detach",
          entry_id: agenda.entry_id,
          event_id: ev.id,
          day: occ.day,
          event: rest,
        });
      } else {
        await opts.ws({ type: "agenda/event/save", entry_id: agenda.entry_id, event: out });
      }
      dlg.close("saved");
    }, T),
  );

  const applyNow = dlg.$("[data-apply-now]");
  applyNow?.addEventListener("click", () =>
    dlg.run(async () => {
      if (!ev.state) return; // nothing to apply: no state chosen
      await opts.ws({
        type: "agenda/override",
        entry_id: agenda.entry_id,
        action: "event",
        event_id: ev.id,
        state: ev.state,
      });
      // the form stays open: it may still be saved, or left
      applyNow.disabled = true;
      applyNow.innerHTML = `<ha-icon icon="mdi:check"></ha-icon>${esc(T.apply_now)}`;
    }, T),
  );

  dlg.$("[data-dup]")?.addEventListener("click", () =>
    dlg.run(async () => {
      const out = build();
      delete out.id;
      if (out.name && !moved()) out.name = `${out.name} (2)`;
      await opts.ws({ type: "agenda/event/save", entry_id: agenda.entry_id, event: out });
      dlg.close("saved");
    }, T),
  );

  dlg.$("[data-del]")?.addEventListener("click", async () => {
    const choice = await confirmDialog(
      host,
      occ
        ? {
            title: `${T.delete_title} · ${source.name}`,
            text: T.delete_series_text,
            buttons: [
              { label: T.cancel, value: "" },
              { label: T.scope_once, value: "once" },
              { label: T.scope_series, value: "series", danger: true },
            ],
          }
        : {
            title: `${T.delete_title} · ${source.name}`,
            text: T.delete_text,
            buttons: [
              { label: T.cancel, value: "" },
              { label: T.delete, value: "series", danger: true },
            ],
          },
    );
    if (!choice) return;
    dlg.run(async () => {
      if (choice === "once") {
        await opts.ws({ type: "agenda/event/detach", entry_id: source.entry_id, event_id: ev.id, day: occ.day });
      } else {
        await opts.ws({ type: "agenda/event/delete", entry_id: source.entry_id, event_id: ev.id });
      }
      dlg.close("deleted");
    }, T);
  });

  return {
    done: dlg.done,
    setHass(h) {
      hass = h;
      updaters.forEach((u) => u(h));
    },
  };
}

/** The same settings on their own, from the All row of the column. */
export function sharedEditor(host, { hass, T, shared, ws }) {
  const dlg = new Dialog(host, { title: T.holidays_title, wide: true });
  dlg.open(
    `<div class="shared-f" data-sec="holidays"></div>`,
    `<span class="grow"></span><button class="btn" data-close>${esc(T.cancel)}</button><button class="btn primary" data-save>${esc(T.save)}</button>`,
    "",
    T.close,
  );
  const common = sharedFields(dlg.$('[data-sec="holidays"]'), { hass, T, shared, ws });
  dlg.$("[data-save]").addEventListener("click", () =>
    dlg.run(async () => {
      await common.save();
      dlg.close("saved");
    }, T),
  );
  return { done: dlg.done };
}

/** opts: { hass, T, agenda, shared, ws, callApi, duplicate }; shared comes from agenda/list. */
export function settingsEditor(host, { hass, T, agenda, shared, ws, callApi, duplicate, groups = [] }) {
  const cfg = structuredClone(agenda.settings);
  cfg.kind = cfg.kind || "none";
  cfg.entities = cfg.entities || [];
  const initialKind = cfg.kind;
  let name = agenda.name;
  let filter = "";
  cfg.follow_absence = cfg.follow_absence !== false;
  cfg.away_state = cfg.away_state ?? null;
  const watch = away.formAgendaWatch(cfg, shared);
  cfg.conditions = conds.formConditions(cfg.conditions);
  const dlg = new Dialog(host, { title: `${T.settings} · ${agenda.name}`, wide: true });

  const body = `<label class="fld"><span>${esc(T.name)}</span><input class="inp" data-name value="${esc(name)}"></label>
    <label class="fld"><span>${esc(T.group)}</span><input class="inp" data-group list="agenda-groups" maxlength="40" placeholder="${esc(T.group_none)}" value="${esc(cfg.group || "")}"><datalist id="agenda-groups">${groups.map((g) => `<option value="${esc(g)}"></option>`).join("")}</datalist><p class="hint">${esc(T.group_hint)}</p></label>
    <div class="fld"><span>${esc(T.color)}</span><div class="swatches" data-swatches></div></div>
    <div class="fld"><span>${esc(T.icon)}</span><div class="swatches" data-agenda-icon></div><p class="hint">${esc(T.agenda_icon_hint)}</p></div>
    <label class="tgl"><input type="checkbox" data-allday-head ${cfg.all_day_header ? "checked" : ""}><span></span>${esc(T.all_day_header)}</label>
    <section data-sec="kind"></section>
    <section data-sec="entities"></section>
    <section data-sec="default"></section>
    <label class="tgl" data-resync-row><input type="checkbox" data-resync ${cfg.resync_on_start ? "checked" : ""}><span></span>${esc(T.resync_on_start)}</label>
    <label class="fld" data-manual-row><span>${esc(T.manual_hold)}</span>
      <select class="inp" data-manual>${Object.entries(T.manual_holds)
        .map(
          ([v, text]) =>
            `<option value="${v}" ${v === (cfg.manual_hold || "next_change") ? "selected" : ""}>${esc(text)}</option>`,
        )
        .join("")}</select>
      <p class="hint">${esc(T.manual_hold_hint)}</p></label>
    <section data-sec="preheat"></section>
    <section data-sec="absence"></section>
    <details class="more" ${cfg.conditions.length ? "open" : ""}><summary>${esc(T.agenda_conditions)}<span data-ccount></span></summary><div data-sec="conditions"></div></details>
    <details class="more"><summary>${esc(T.holidays_title)}</summary><div class="shared-f" data-sec="holidays"></div></details>`;
  const footer = `<button class="btn danger flat" data-del>${esc(T.delete)}</button>
    <button class="btn flat" data-dup>${esc(T.duplicate)}</button>
    <button class="btn flat" data-apply>${esc(T.resync_now)}</button>
    <span class="foot-end"><button class="btn" data-close>${esc(T.cancel)}</button><button class="btn primary" data-save>${esc(T.save)}</button></span>`;
  dlg.open(body, footer, "", T.close);

  const view = () => ({ ...agenda, settings: cfg });
  const sections = {
    swatches() {
      const box = dlg.$("[data-swatches]");
      box.innerHTML =
        SWATCHES.map(
          (c) =>
            `<button class="swatch ${cfg.color === c ? "on" : ""}" data-color="${esc(c)}" style="--c:${esc(c)}"></button>`,
        ).join("") + `<input type="color" class="swatch-input" data-color-input value="${esc(cfg.color)}">`;
      box.querySelectorAll("[data-color]").forEach((b) =>
        b.addEventListener("click", () => {
          cfg.color = b.dataset.color;
          sections.swatches();
        }),
      );
      box.querySelector("[data-color-input]").addEventListener("change", (x) => {
        cfg.color = x.target.value;
        sections.swatches();
      });
    },
    icon: () => kinds.agendaIconPicker(dlg.$("[data-agenda-icon]"), view, T),
    kind() {
      const sec = dlg.$('[data-sec="kind"]');
      const hint = T.kind_hints[cfg.kind] || T.kind_hints.other;
      sec.innerHTML = `<div class="fld"><span>${esc(T.kind)}</span><div class="kinds">${Object.keys(kinds.KIND_DOMAINS)
        .map(
          (k) =>
            `<button class="kind ${cfg.kind === k ? "on" : ""}" data-kind="${k}"><ha-icon icon="${kinds.KIND_ICONS[k]}"></ha-icon>${esc(T.kinds[k])}</button>`,
        )
        .join(
          "",
        )}</div><p class="hint">${esc(hint)}${cfg.kind !== initialKind && initialKind !== "none" ? ` <b>${esc(T.kind_change)}</b>` : ""}</p></div>`;
      sec.querySelectorAll("[data-kind]").forEach((b) =>
        b.addEventListener("click", () => {
          if (cfg.kind === b.dataset.kind) return;
          cfg.kind = b.dataset.kind;
          const same = cfg.kind === initialKind;
          cfg.entities = same ? structuredClone(agenda.settings.entities || []) : [];
          cfg.default_state = same ? structuredClone(agenda.settings.default_state ?? null) : kinds.defaultOf(cfg.kind);
          filter = "";
          sections.kind();
          if (!dlg.$("[data-icon-input]").value) sections.icon();
          sections.entities();
          sections.default();
          sections.preheat();
          sections.absence();
        }),
      );
      dlg.$("[data-resync-row]").hidden = cfg.kind === "none";
      dlg.$("[data-manual-row]").hidden = cfg.kind === "none";
      dlg.$("[data-apply]").hidden = cfg.kind === "none";
    },
    entities() {
      const sec = dlg.$('[data-sec="entities"]');
      if (cfg.kind === "none") {
        sec.innerHTML = "";
        return;
      }
      sec.innerHTML = `<div class="fld"><span>${esc(T.entities)}</span>
        <input class="inp" data-filter placeholder="${esc(T.search)}" value="${esc(filter)}"><div class="clim" data-clim></div></div>`;
      sec.querySelector("[data-filter]").addEventListener("input", (x) => {
        filter = x.target.value;
        sections.list();
      });
      sections.list();
    },
    list() {
      const box = dlg.$("[data-clim]");
      if (!box) return;
      const f = filter.toLowerCase();
      const label = (s) => friendlyName(hass, s.entity_id);
      const where = (s) => areaName(hass, s.entity_id);
      const rows = kinds
        .entityRows(hass, cfg.kind, cfg.entities)
        .sort(
          (a, b) =>
            cfg.entities.includes(b.entity_id) - cfg.entities.includes(a.entity_id) || label(a).localeCompare(label(b)),
        )
        .filter((s) => !f || `${label(s)} ${where(s)} ${s.entity_id}`.toLowerCase().includes(f));
      const one = { ...agenda, settings: { ...cfg } };
      box.innerHTML = rows.length
        ? rows
            .map((s) => {
              one.settings.entities = [s.entity_id];
              return `<label class="clim-row"><input type="checkbox" data-cl="${esc(s.entity_id)}" ${cfg.entities.includes(s.entity_id) ? "checked" : ""}>
                <span><b>${esc(label(s))}</b><small>${esc([where(s), !s.missing && s.entity_id].filter(Boolean).join(" · "))}</small></span>
                <em class="${s.missing ? "missing" : ""}">${esc(s.missing ? T.missing_entity : kinds.liveText(hass, one, T))}</em></label>`;
            })
            .join("")
        : `<div class="clim-empty">${esc(T.no_entity)}</div>`;
      box.querySelectorAll("[data-cl]").forEach((c) =>
        c.addEventListener("change", () => {
          const id = c.dataset.cl;
          cfg.entities = c.checked ? [...cfg.entities, id] : cfg.entities.filter((x) => x !== id);
          sections.default();
          sections.preheat();
        }),
      );
    },
    default() {
      const sec = dlg.$('[data-sec="default"]');
      if (cfg.kind === "none") {
        sec.innerHTML = "";
        return;
      }
      sec.innerHTML = `<div class="fld"><span>${esc(T.default_state)}</span>${kinds.statePicker(hass, view(), cfg.default_state, T, { allowNone: true, noneLabel: T.none })}</div>`;
      kinds.bindState(sec, {
        hass,
        agenda: view(),
        T,
        get: () => cfg.default_state,
        set: (v) => (cfg.default_state = v),
        rerender: sections.default,
      });
    },
    preheat() {
      const reset = async () => {
        const buttons = [
          { label: T.cancel, value: "" },
          { label: T.preheat_reset, value: "yes", danger: true },
        ];
        if (!(await confirmDialog(host, { title: T.preheat_reset, text: T.preheat_reset_text, buttons }))) return;
        await ws({ type: "agenda/preheat/reset", entry_id: agenda.entry_id });
        const { agendas } = await ws({ type: "agenda/list" });
        agenda.preheat = agendas.find((a) => a.entry_id === agenda.entry_id)?.preheat;
        sections.preheat();
      };
      preheatSection(dlg.$('[data-sec="preheat"]'), { hass, T, agenda, cfg, reset });
    },
    absence() {
      const sec = dlg.$('[data-sec="absence"]');
      const picker =
        cfg.follow_absence && cfg.kind !== "none"
          ? `<div class="fld"><span>${esc(T.away_state)}</span>${kinds.statePicker(hass, view(), cfg.away_state, T, { allowNone: true, noneLabel: T.away_default })}</div>`
          : "";
      const presence =
        !cfg.follow_absence && cfg.kind !== "none"
          ? `<label class="fld"><span>${esc(T.presence)}</span>
              <div class="row tight"><input type="number" class="inp num" min="0" max="60" step="5" data-jitter value="${Number(cfg.presence_jitter) || 0}"> min</div>
              <p class="hint">${esc(T.presence_hint)}</p></label>`
          : "";
      sec.innerHTML = `<label class="tgl"><input type="checkbox" data-follow ${cfg.follow_absence ? "checked" : ""}><span></span>${esc(T.follow_absence)}</label>${picker}${presence}${cfg.follow_absence ? away.agendaWatchFields(hass, watch, { agenda, shared, T }) : ""}`;
      away.bindAgendaWatch(sec, hass, watch, sections.absence);
      sec.querySelector("[data-jitter]")?.addEventListener("change", (x) => {
        cfg.presence_jitter = Math.max(0, Math.min(60, Math.round(Number(x.target.value) || 0)));
      });
      sec.querySelector("[data-follow]").addEventListener("change", (x) => {
        cfg.follow_absence = x.target.checked;
        sections.absence();
      });
      if (picker)
        kinds.bindState(sec, {
          hass,
          agenda: view(),
          T,
          get: () => cfg.away_state,
          set: (v) => (cfg.away_state = v),
          rerender: sections.absence,
        });
    },
    conditions: () =>
      conds.conditionsEditor(dlg.$('[data-sec="conditions"]'), {
        hass,
        T,
        model: cfg,
        hint: `<p class="hint">${esc(T.agenda_conditions_hint)}</p>`,
        onRender: (n) => (dlg.$("[data-ccount]").textContent = n ? ` · ${n}` : ""),
      }),
  };
  Object.values(sections).forEach((fn) => fn());
  const common = sharedFields(dlg.$('[data-sec="holidays"]'), { hass, T, shared, ws });

  dlg.$("[data-name]").addEventListener("input", (x) => (name = x.target.value));
  dlg.$("[data-group]").addEventListener("input", (x) => (cfg.group = x.target.value.trim()));
  dlg.$("[data-resync]").addEventListener("change", (x) => (cfg.resync_on_start = x.target.checked));
  dlg.$("[data-allday-head]").addEventListener("change", (x) => (cfg.all_day_header = x.target.checked));
  dlg.$("[data-manual]").addEventListener("change", (x) => (cfg.manual_hold = x.target.value));

  const save = async () => {
    await ws({
      type: "agenda/settings/save",
      entry_id: agenda.entry_id,
      name: name.trim() || agenda.name,
      settings: {
        color: cfg.color,
        icon: cfg.icon,
        group: cfg.group || "",
        kind: cfg.kind,
        entities: cfg.kind === "none" ? [] : cfg.entities,
        default_state: cfg.kind === "none" ? null : (cfg.default_state ?? null),
        resync_on_start: !!cfg.resync_on_start,
        manual_hold: cfg.manual_hold || "next_change",
        presence_jitter: cfg.kind === "none" || cfg.follow_absence ? 0 : Number(cfg.presence_jitter) || 0,
        follow_absence: !!cfg.follow_absence,
        auto_absence: cfg.follow_absence ? away.storedAgendaWatch(watch) : null,
        away_state: cfg.kind === "none" ? null : (cfg.away_state ?? null),
        all_day_header: !!cfg.all_day_header,
        ...preheatSettings(cfg),
        ...conds.putConditions({}, cfg),
      },
    });
    await common.save();
  };
  dlg.$("[data-save]").addEventListener("click", () =>
    dlg.run(async () => {
      await save();
      dlg.close("saved");
    }, T),
  );
  dlg.$("[data-apply]").addEventListener("click", () =>
    dlg.run(async () => {
      await save();
      await ws({ type: "agenda/resync", entry_id: agenda.entry_id });
      dlg.close("saved");
    }, T),
  );
  dlg.$("[data-dup]").addEventListener("click", () =>
    dlg.run(async () => {
      // closed without a result: the panel shows the copy itself
      if (!(await duplicate(() => dlg.close(null)))) dlg.busy(false);
    }, T),
  );
  dlg.$("[data-del]").addEventListener("click", async () => {
    const ok = await confirmDialog(host, {
      title: T.delete_agenda,
      text: T.delete_agenda_text,
      buttons: [
        { label: T.cancel, value: "" },
        { label: T.delete, value: "yes", danger: true },
      ],
    });
    if (ok)
      dlg.run(async () => {
        await callApi("DELETE", `config/config_entries/entry/${agenda.entry_id}`);
        dlg.close("deleted");
      }, T);
  });
  return { done: dlg.done, setHass: (h) => (hass = h) };
}
