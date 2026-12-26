// Dashboard card: today for every agenda, one agenda's week, or the next changes.
// Clicking it opens the panel; the next changes view also skips ahead and resumes,
// and every view starts and ends the absence mode.
//
//   type: custom:agenda-card
//   view: house            # or week, or next
//   agenda: Bedroom        # week view: name of the agenda
//   agendas: [Bedroom]     # house and next views: only these agendas, in this order (optional)
//   group: Heating         # house and next views: only the agendas of this group (optional)
//   names: {Bedroom: Bed}  # a shorter name in the card (optional)
//   title: Heating         # optional, "" for none
//   icon: mdi:radiator     # optional
//   absence: false         # no absence button nor banner (optional)
//   tap_action: {action: none}   # optional, opens the panel by default
//   start_hour: 6          # house view: the hours shown (optional)
//   end_hour: 23
//   name_width: 120        # house view, in px (optional)
//   icons: true            # house view: each agenda's icon in place of its name (optional)
//   row_height: 32         # house view, in px (optional)
//   live: false            # house view: no line of what each device does (optional)
//   curve: false           # house view: no temperature curve (optional)
//   buttons: false         # next view: no skip nor resume button (optional)
//   days: 3                # week view: this many days from today (optional)
//   hour_height: 24        # week view, in px (optional)
//   skipped: false         # week view: no skipped events (optional)

const int = (value, min, max) => {
  const n = Math.round(Number(value));
  return value !== "" && value !== null && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};

const V = new URL(import.meta.url).search;
const lib = await import(`./agenda-lib.js${V}`);
const views = await import(`./agenda-views.js${V}`);
const { ownAwayHtml } = await import(`./agenda-absence.js${V}`);

const { DAY, dayOf, esc, firstWeekday, fmtDay, loadHaComponents, nowWall, wall, wallDate, weekStart, wm, texts } = lib;

class AgendaCard extends HTMLElement {
  static getStubConfig() {
    return { view: "house" };
  }

  static getConfigElement() {
    return document.createElement("agenda-card-editor");
  }

  setConfig(config) {
    this._config = { view: "house", ...config };
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.innerHTML = `<style>${views.VIEW_STYLES}${CARD_STYLES}</style><ha-card></ha-card>`;
      this.shadowRoot.querySelector("ha-card").addEventListener("click", (e) => this._onClick(e));
    }
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    const moved = !first && firstWeekday(hass) !== firstWeekday(this._hass);
    this._hass = hass;
    this.T = texts(hass);
    if (first) {
      this._subscribe();
      this._load();
    } else if (moved) this._load();
    else {
      this.shadowRoot?.querySelectorAll("[data-live]").forEach((el) => {
        const a = this._data?.agendas.find((x) => x.entry_id === el.dataset.live);
        if (a) el.textContent = views.liveText(hass, a, this.T);
      });
    }
  }

  constructor() {
    super();
    for (const prop of ["hass", "config"]) {
      if (Object.prototype.hasOwnProperty.call(this, prop)) {
        const value = this[prop];
        delete this[prop];
        this._pending = { ...(this._pending || {}), [prop]: value };
      }
    }
  }

  connectedCallback() {
    if (this._pending?.hass) {
      const h = this._pending.hass;
      this._pending = null;
      this.hass = h;
    }
    this._tick = setInterval(() => this._render(), 60000);
    if (this._hass && !this._unsub) {
      this._subscribe();
      this._load();
    }
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    this._unsub?.then((u) => u()).catch(() => {});
    this._unsub = null;
  }

  getCardSize() {
    if (this._config?.view === "next") return 1 + this._agendas().length;
    return this._config?.view === "week" ? 10 : 4;
  }

  /** The hours of the house view, [first, last], or null for the whole day. */
  _hours() {
    const c = this._config;
    if (c.start_hour == null && c.end_hour == null) return null;
    const first = int(c.start_hour ?? 0, 0, 23) ?? 0;
    const last = int(c.end_hour ?? 24, first + 1, 24) ?? 24;
    return [first, last];
  }

  /** The week view: a whole week, or fewer days from today. */
  _days() {
    return int(this._config.days ?? 7, 1, 7) ?? 7;
  }

  _firstDay(now) {
    const whole = this._config.view === "week" && this._days() === 7;
    return whole ? weekStart(now, firstWeekday(this._hass)) : dayOf(now);
  }

  _subscribe() {
    this._unsub = this._hass.connection.subscribeMessage(
      () => {
        clearTimeout(this._t);
        this._t = setTimeout(() => this._load(), 200);
      },
      { type: "agenda/subscribe" },
    );
    this._unsub.catch(() => (this._unsub = null));
  }

  /** The agendas shown, in the order of the card's list, under the card's names. */
  _agendas() {
    const all = this._data?.agendas || [];
    const find = (key) => all.find((a) => a.name === key || a.entry_id === key);
    const names = this._config.names || {};
    const named = (a) => {
      const name = names[a.name] ?? names[a.entry_id];
      return name ? { ...a, name: String(name) } : a;
    };
    if (this._config.view !== "week") {
      const { agendas: only, group } = this._config;
      if (group) return lib.byGroup(all.filter((a) => lib.groupOf(a) === group)).map(named);
      if (!only) return lib.byGroup(all).map(named);
      const list = [].concat(only).map(find).filter(Boolean);
      return list.filter((a, i) => list.indexOf(a) === i).map(named);
    }
    const a = find(this._config.agenda) || all[0];
    return a ? [named(a)] : [];
  }

  async _load() {
    try {
      this._data = await this._hass.callWS({ type: "agenda/list" });
      if (this._config.view === "next") {
        this._error = null;
        this._render();
        return;
      }
      const now = nowWall(this._data.time_zone);
      const first = this._firstDay(now);
      const days = this._config.view === "week" ? this._days() : 1;
      const res = await this._hass.callWS({
        type: "agenda/occurrences",
        start: wallDate(first),
        end: wallDate(first + days * DAY),
      });
      this._occ = res.agendas || {};
      this._skipped = res.skipped || {};
      this._holidays = res.holidays || {};
      this._vacation = res.vacation || {};
      this._history =
        this._config.view === "week" || this._config.curve === false
          ? {}
          : await lib
              .climateHistory((m) => this._hass.callWS(m), this._agendas(), first, this._data.time_zone)
              .catch(() => ({}));
      this._error = null;
    } catch (err) {
      this._error = err.message || String(err);
    }
    this._render();
  }

  /** Events, pauses and overrides, as in the panel: admins, or everyone when the shared settings allow it. */
  _canEdit() {
    return Boolean(this._hass?.user?.is_admin || this._data?.shared?.allow_users);
  }

  /** The absence, which the shared settings may open to everyone on its own. */
  _canAbsence() {
    return Boolean(this._hass?.user?.is_admin || this._data?.shared?.allow_absence);
  }

  _awayHtml(T) {
    if (this._config.absence === false) return "";
    const own = this._agendas().filter((a) => a.own_absence);
    const ownHtml = own.length ? `<div class="away">${ownAwayHtml(own, T, this._canAbsence())}</div>` : "";
    const absence = this._data?.shared?.absence;
    if (!absence) return ownHtml;
    const until = absence.until
      ? `${fmtDay(wm(absence.until), T._lang, { weekday: "short", day: "numeric", month: "short" })} ${wall(wm(absence.until)).slice(11)}`
      : null;
    return `<div class="away"><ha-icon icon="mdi:home-export-outline"></ha-icon><span>${esc(absence.auto ? T.absence_auto : T.absence_on(until))}</span>
      ${this._canAbsence() ? `<button data-absence-stop>${esc(T.absence_stop)}</button>` : ""}</div>${ownHtml}`;
  }

  _render() {
    if (!this.shadowRoot || !this._config) return;
    const T = this.T || texts(this._hass);
    let body;
    if (this._error) body = `<div class="msg">${esc(this._error)}</div>`;
    else if (!this._data) body = `<div class="msg">…</div>`;
    else if (!this._data.agendas.length) body = `<div class="msg">${esc(T.no_agenda)}</div>`;
    else {
      const now = nowWall(this._data.time_zone);
      const ctx = {
        hass: this._hass,
        T,
        agendas: this._agendas(),
        // the titles of the groups, unless the agendas are listed in an order of their own
        titles: !this._config.agendas,
        allAgendas: this._data.agendas,
        occ: this._occ || {},
        skipped: this._skipped || {},
        holidays: this._holidays || {},
        vacation: this._vacation || {},
        now,
        editable: false,
      };
      const c = this._config;
      // the same rights as editing events in the panel
      const steer = this._canEdit() && c.buttons !== false;
      if (c.view === "next") body = views.renderNext({ ...ctx, steer });
      else if (c.view === "week") {
        const hourH = int(c.hour_height, 12, 60) ?? 20;
        const week = {
          ...ctx,
          firstDay: this._firstDay(now),
          days: this._days(),
          hourH,
          hideSkipped: c.skipped === false,
        };
        body = `<div class="scroll">${views.renderWeek(week)}</div>`;
      } else {
        const width = int(c.name_width, 40, 400);
        const height = int(c.row_height, 16, 120);
        const looks = `${width ? `--name-w: ${width}px;` : ""}${height ? `--row-h: ${height}px;` : ""}`;
        const house = {
          ...ctx,
          day: dayOf(now),
          history: this._history,
          hours: this._hours(),
          live: c.live !== false,
          icons: c.icons === true,
        };
        // the width given wins over the one of the icons
        body = `${looks ? `<style>.hs, .hs.icons { ${looks} }</style>` : ""}${views.renderHouse(house)}`;
      }
    }
    const view = this._config.view;
    const title =
      this._config.title ?? (view === "week" ? this._agendas()[0]?.name : view === "next" ? T.next_changes : T.title);
    const away = Boolean(this._data?.shared?.absence);
    const awayButton =
      this._data && this._config.absence !== false && this._canAbsence()
        ? `<button class="ic ${away ? "on" : ""}" data-absence title="${esc(T.absence_title)}" aria-label="${esc(T.absence_title)}">
            <ha-icon icon="mdi:home-export-outline"></ha-icon></button>`
        : "";
    const icon = this._config.icon || "mdi:calendar-month";
    const head =
      title || awayButton
        ? `<div class="head">${title ? `<ha-icon icon="${esc(icon)}"></ha-icon><span>${esc(title)}</span>` : ""}${awayButton}</div>`
        : "";
    const card = this.shadowRoot.querySelector("ha-card");
    card.classList.toggle("still", this._config.tap_action?.action === "none");
    card.innerHTML = `${head}${this._data ? this._awayHtml(T) : ""}<div class="body ${this._config.view}">${body}</div>`;
    requestAnimationFrame(() => views.fitLabels(this.shadowRoot));
  }

  async _onClick(e) {
    const button = e.target.closest("[data-advance], [data-resume]");
    if (button) {
      const action = button.dataset.advance ? "next" : "resume";
      const id = button.dataset.advance || button.dataset.resume;
      button.disabled = true;
      lib
        .callWS(this._hass, { type: "agenda/override", entry_id: id, action })
        .catch((err) => (this._error = err.message || String(err)))
        .finally(() => this._load());
      return;
    }
    const stop = e.target.closest("[data-absence-stop]");
    if (stop) {
      const one = stop.dataset.absenceStop ? { entry_id: stop.dataset.absenceStop } : {};
      await lib
        .callWS(this._hass, { type: "agenda/absence/set", active: false, ...one })
        .catch((err) => (this._error = err.message || String(err)));
      this._load();
      return;
    }
    if (e.target.closest("[data-absence]")) {
      if (await this._absenceDialog()) this._load();
      return;
    }
    // the banner is not a way into the panel
    if (e.target.closest(".away")) return;
    const tap = this._config.tap_action;
    if (tap?.action) {
      // run by Home Assistant, as for its own cards
      if (tap.action !== "none")
        this.dispatchEvent(
          new CustomEvent("hass-action", {
            bubbles: true,
            composed: true,
            detail: { config: this._config, action: "tap" },
          }),
        );
      return;
    }
    history.pushState(null, "", "/agenda");
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  }

  /** The panel's absence window, on the page itself: a dashboard can clip what a card holds. */
  async _absenceDialog() {
    const dialogs = await import(`./agenda-dialogs.js${V}`);
    const holder = document.createElement("div");
    const root = holder.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${DIALOG_HOST_STYLES}${dialogs.DIALOG_STYLES}</style><div></div>`;
    document.body.appendChild(holder);
    try {
      return await dialogs.absenceDialog(root.lastElementChild, {
        T: this.T,
        absence: this._data.shared.absence,
        now: nowWall(this._data.time_zone),
        ws: (m) => lib.callWS(this._hass, m),
      });
    } finally {
      holder.remove();
    }
  }
}

const DIALOG_HOST_STYLES = `
  :host {
    color: var(--primary-text-color);
    font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, Roboto, sans-serif));
    --agenda-hover: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    --agenda-input: color-mix(in srgb, var(--primary-text-color) 3%, var(--card-background-color));
  }
  [hidden] { display: none !important; }
  ha-icon { --mdc-icon-size: 20px; }
`;

const CARD_STYLES = `
  :host {
    --agenda-line: color-mix(in srgb, var(--divider-color) 75%, transparent);
    --agenda-today: color-mix(in srgb, var(--primary-color) 5%, transparent);
    --agenda-now: var(--error-color, #db4437);
    --agenda-hover: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    --agenda-track: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
    --agenda-holiday: var(--error-color, #db4437);
    --agenda-vacation: #43a047;
  }
  ha-card { cursor: pointer; overflow: hidden; }
  ha-card.still, ha-card.still .seg, ha-card.still .hs-name { cursor: default; }
  .head { display: flex; align-items: center; gap: 10px; padding: 14px 16px 4px; font-size: 18px; font-weight: 500; }
  .head > ha-icon { color: var(--primary-color); --mdc-icon-size: 22px; }
  .head span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .head .ic { margin: -6px -8px -6px auto; flex: none; border: none; background: none; color: var(--secondary-text-color); cursor: pointer;
    border-radius: 50%; width: 40px; height: 40px; display: inline-grid; place-items: center; }
  .head .ic:hover { background: var(--agenda-hover); }
  .head .ic.on { color: var(--warning-color, #f57c00); }
  .head .ic ha-icon { --mdc-icon-size: 22px; }
  .away { display: flex; align-items: center; gap: 8px 10px; flex-wrap: wrap; margin: 8px 12px 4px; padding: 8px 12px; border-radius: 12px;
    background: color-mix(in srgb, var(--warning-color, #f57c00) 14%, var(--card-background-color));
    border: 1px solid color-mix(in srgb, var(--warning-color, #f57c00) 45%, transparent); font-size: 14px; font-weight: 500; cursor: default; }
  .away ha-icon { color: var(--warning-color, #f57c00); --mdc-icon-size: 20px; }
  .away span { margin-right: auto; }
  .away button { font: inherit; font-size: 13px; font-weight: 500; border-radius: 99px; padding: 5px 12px; cursor: pointer;
    border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color); }
  .away button:hover { background: var(--agenda-hover); }
  .body { padding: 4px 12px 14px; }
  .body.week { padding: 4px 0 0; }
  .scroll { overflow-x: auto; }
  .hs { --name-w: 150px; }
  .msg { padding: 16px; color: var(--secondary-text-color); }
  .ev, .seg { cursor: pointer; }
  .wk-col { cursor: pointer; }
  @media (max-width: 500px) { .hs { --name-w: 84px; } .hs-name small { display: none; } }
`;

/** The card's settings in the dashboard editor, with Home Assistant's own form. */
class AgendaCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._load();
    else if (this._form) this._form.hass = hass;
  }

  async _load() {
    try {
      const data = await this._hass.callWS({ type: "agenda/list" });
      this._names = lib.byGroup(data.agendas).map((a) => a.name);
      this._groupOf = Object.fromEntries(data.agendas.map((a) => [a.name, lib.groupOf(a)]));
    } catch (_err) {
      this._names = [];
      this._groupOf = {};
    }
    await loadHaComponents();
    await Promise.race([customElements.whenDefined("ha-form"), new Promise((r) => setTimeout(r, 5000))]);
    this._render();
  }

  _render() {
    if (!this._hass || !this._config || !this._names || !customElements.get("ha-form")) return;
    const T = texts(this._hass);
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.addEventListener("value-changed", (e) => this._changed(e.detail.value));
      this.replaceChildren(this._form);
    }
    const c = this._config;
    const view = c.view || "house";
    const options = this._names.map((name) => ({ value: name, label: name }));
    const views = [
      ["house", T.house],
      ["week", T.week],
      ["next", T.next_changes],
    ].map(([value, label]) => ({ value, label }));
    const number = (min, max) => ({ number: { min, max, mode: "box" } });
    // one field per agenda shown, labelled with its own name
    const groups = [...new Set(Object.values(this._groupOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    this._shown = this._shownOf(c);
    this._nameFields = this._shown.map((name) => ({ name, selector: { text: {} } }));
    const display = {
      house: [
        { name: "start_hour", selector: number(0, 23) },
        { name: "end_hour", selector: number(1, 24) },
        { name: "name_width", selector: number(40, 400) },
        { name: "row_height", selector: number(16, 120) },
        { name: "icons", selector: { boolean: {} } },
        { name: "live", selector: { boolean: {} } },
        { name: "curve", selector: { boolean: {} } },
      ],
      week: [
        { name: "days", selector: number(1, 7) },
        { name: "hour_height", selector: number(12, 60) },
        { name: "skipped", selector: { boolean: {} } },
      ],
      next: [{ name: "buttons", selector: { boolean: {} } }],
    }[view];
    this._form.hass = this._hass;
    this._form.schema = [
      { name: "view", selector: { select: { mode: "dropdown", options: views } } },
      ...(view !== "week" && groups.length
        ? [
            {
              name: "group",
              selector: {
                select: {
                  mode: "dropdown",
                  options: ["", ...groups].map((g) => ({ value: g, label: g || T.group_none })),
                },
              },
            },
          ]
        : []),
      view === "week"
        ? { name: "agenda", selector: { select: { mode: "dropdown", options } } }
        : c.group
          ? null
          : { name: "agendas", selector: { select: { multiple: true, reorder: true, options } } },
      { name: "title", selector: { text: {} } },
      { name: "icon", selector: { icon: {} } },
      { name: "absence", selector: { boolean: {} } },
      ...(this._nameFields.length
        ? [{ type: "expandable", name: "names", title: T.card_names, icon: "mdi:rename", schema: this._nameFields }]
        : []),
      { type: "expandable", name: "", title: T.card_display, icon: "mdi:tune-variant", schema: display },
      { name: "tap_action", selector: { ui_action: {} } },
    ].filter(Boolean);
    const labels = {
      view: T.card_view,
      agenda: T.agenda,
      agendas: T.card_agendas,
      group: T.card_group,
      title: T.card_title,
      icon: T.card_icon,
      absence: T.card_absence,
      tap_action: T.card_tap,
      start_hour: T.card_start_hour,
      end_hour: T.card_end_hour,
      name_width: T.card_name_width,
      row_height: T.card_row_height,
      icons: T.card_icons,
      live: T.card_live,
      curve: T.card_curve,
      buttons: T.card_buttons,
      days: T.card_days,
      hour_height: T.card_hour_height,
      skipped: T.card_skipped,
    };
    this._form.computeLabel = (s) => (this._nameFields.includes(s) ? s.name : labels[s.name] || s.name);
    // shown unless turned off
    const on = (key) => c[key] !== false;
    this._form.data = {
      ...c,
      view,
      absence: on("absence"),
      live: on("live"),
      curve: on("curve"),
      buttons: on("buttons"),
      skipped: on("skipped"),
      names: { ...(c.names || {}) },
    };
  }

  /** The agendas a configuration shows, one name field each. */
  _shownOf(c) {
    if ((c.view || "house") === "week") return [c.agenda || this._names[0]].filter(Boolean);
    if (c.group) return this._names.filter((name) => this._groupOf[name] === c.group);
    return [].concat(c.agendas || this._names);
  }

  _changed(value) {
    const before = this._config;
    const config = { ...value };
    delete config.names;
    // empty fields are left out of the YAML
    for (const key of Object.keys(config)) {
      const v = config[key];
      const empty = v && typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length;
      if (v === "" || v == null || (Array.isArray(v) && !v.length) || empty) delete config[key];
    }
    // shown unless turned off: only false is written
    for (const key of ["absence", "live", "curve", "buttons", "skipped"]) if (config[key] !== false) delete config[key];
    // hidden unless turned on: only true is written
    if (config.icons !== true) delete config.icons;
    const only = {
      house: ["agendas", "group", "start_hour", "end_hour", "name_width", "row_height", "icons", "live", "curve"],
      week: ["agenda", "days", "hour_height", "skipped"],
      next: ["agendas", "group", "buttons"],
    };
    const view = config.view || "house";
    // a group, or the week view, takes the place of a list of agendas, which comes back
    // once they are left
    const kept = (this._kept ||= { names: {} });
    const listed = (c) => !c.group && (c.view || "house") !== "week";
    if (listed(before)) kept.agendas = config.agendas;
    if (!listed(config)) delete config.agendas;
    else if (!listed(before) && kept.agendas) config.agendas = kept.agendas;
    const others = new Set(Object.values(only).flat());
    for (const key of only[view]) others.delete(key);
    for (const key of others) delete config[key];
    // the names of the agendas shown, and only those written; the others wait aside while
    // editing, should their agenda be shown again
    const typed = value.names || {};
    for (const key of this._shown) if (!String(typed[key] ?? "").trim()) delete kept.names[key];
    const shown = this._shownOf(config);
    const names = {};
    for (const [key, name] of Object.entries({ ...kept.names, ...typed })) {
      if (!String(name ?? "").trim()) continue;
      if (shown.includes(key)) names[key] = name;
      else kept.names[key] = name;
    }
    if (Object.keys(names).length) config.names = names;
    this._config = config;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
    this._render();
  }
}

if (!customElements.get("agenda-card")) customElements.define("agenda-card", AgendaCard);
if (!customElements.get("agenda-card-editor")) customElements.define("agenda-card-editor", AgendaCardEditor);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "agenda-card",
  name: "Agenda",
  description: "The day of every room, the week of one agenda, or what changes next.",
  preview: false,
});
