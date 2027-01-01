// Shared helpers for the panel and the card.
//
// Times are naive local times in Home Assistant's zone ("2026-11-02T21:30").
// They are handled as "wall minutes" (minutes since the epoch of the UTC date
// with the same digits) so nothing depends on the browser's time zone.

const V = new URL(import.meta.url).search;
const { TEXTS } = await import(`./agenda-texts.js${V}`);

export function texts(hass) {
  const lang = (hass?.locale?.language || hass?.language || "en").slice(0, 2);
  return { ...TEXTS.en, ...(TEXTS[lang] || {}), _lang: hass?.locale?.language || hass?.language || "en" };
}

/** A websocket call whose error message is in the user's language when the backend gives
 * a translation key, as Home Assistant does for actions. Otherwise the English message stays. */
export async function callWS(hass, msg) {
  try {
    return await hass.callWS(msg);
  } catch (err) {
    const { translation_domain: domain, translation_key: key } = err || {};
    if (!domain || !key || !hass.loadBackendTranslation) throw err;
    let message = "";
    try {
      const localize = await hass.loadBackendTranslation("exceptions", domain);
      message = localize(`component.${domain}.exceptions.${key}.message`, err.translation_placeholders || {});
    } catch (_e) {
      // the English message stays
    }
    throw message ? { ...err, message } : err;
  }
}

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function friendlyName(hass, entityId) {
  const state = hass?.states?.[entityId];
  if (!state) return entityId;
  try {
    // the name Home Assistant's own cards show (2026.4 and later)
    return hass.formatEntityName?.(state) || state.attributes.friendly_name || entityId;
  } catch (_err) {
    return state.attributes.friendly_name || entityId;
  }
}

/** The area of an entity, as Home Assistant names it; empty when unknown. */
export function areaName(hass, entityId) {
  const state = hass?.states?.[entityId];
  try {
    return (state && hass.formatEntityName?.(state, [{ type: "area" }])) || "";
  } catch (_err) {
    return "";
  }
}

// in a list of condition calendars, the public holidays and the weekend
export const HOLIDAYS = "holidays";
export const WEEKEND = "weekend";
export const DAY_CALENDARS = [HOLIDAYS, WEEKEND];

export function calendarName(hass, id, T) {
  return { [HOLIDAYS]: T.holidays, [WEEKEND]: T.weekend_days }[id] ?? friendlyName(hass, id);
}

export const DAY = 1440;

export function wm(text) {
  const [d, t] = text.split("T");
  const [y, mo, da] = d.split("-").map(Number);
  const [h, mi] = (t || "00:00").split(":").map(Number);
  return Date.UTC(y, mo - 1, da, h, mi) / 60000;
}

const pad = (n) => String(n).padStart(2, "0");

export function wallDate(m) {
  const d = new Date(m * 60000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function wallTime(m) {
  const d = new Date(m * 60000);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function wall(m) {
  return `${wallDate(m)}T${wallTime(m)}`;
}

export const dayOf = (m) => Math.floor(m / DAY) * DAY;
export const weekday = (m) => (new Date(m * 60000).getUTCDay() + 6) % 7; // Monday = 0

const WEEK_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
// for browsers that do not tell the first day of a language
const FROM_SUNDAY = ["BR", "CA", "HK", "ID", "IL", "IN", "JP", "KR", "MX", "PT", "TH", "TW", "US", "ZA"];
const FROM_SATURDAY = ["AE", "AF", "DZ", "EG", "IR"];

/** The first day of the week in the user's Home Assistant profile (Monday = 0), by default the
 *  one of their language. */
export function firstWeekday(hass) {
  const set = WEEK_DAYS.indexOf(hass?.locale?.first_weekday);
  if (set >= 0) return set;
  try {
    const locale = new Intl.Locale(hass?.locale?.language || hass?.language || "en");
    const info = locale.getWeekInfo?.() || locale.weekInfo;
    if (info) return (info.firstDay + 6) % 7;
    const { region } = locale.maximize();
    return FROM_SUNDAY.includes(region) ? 6 : FROM_SATURDAY.includes(region) ? 5 : 0;
  } catch (_e) {
    return 0;
  }
}

/** The first day of the week containing `m`, for weeks that start on `first` (Monday = 0). */
export const weekStart = (m, first) => dayOf(m) - ((weekday(m) - first + 7) % 7) * DAY;

/** Weekdays (Monday = 0) in the order of a week that starts on `first`. */
export const weekOrder = (days, first) => [...days].sort((a, b) => ((a - first + 7) % 7) - ((b - first + 7) % 7));

/** Wall minutes "now" in Home Assistant's time zone. */
export function nowWall(timeZone) {
  return wallAt(new Date(), timeZone);
}

/** Wall minutes of a moment in Home Assistant's time zone. */
export function wallAt(moment, timeZone) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(moment)
      .map((p) => [p.type, p.value]),
  );
  return wm(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`);
}

/** The moment (ms since the epoch) of wall minutes in Home Assistant's time zone. */
export function epochOf(m, timeZone) {
  let guess = m * 60000;
  for (let i = 0; i < 2; i++) guess -= (wallAt(new Date(guess), timeZone) - m) * 60000;
  return guess;
}

const mean = (values) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null);

/** Measured temperature and setpoint of each thermostat agenda over a day, from the recorder:
 *  {entry_id: [[wall minute, measured, setpoint or null when off], ...]}. Measured is the room
 *  sensor when one is chosen, else the mean of the thermostats; the setpoint, the mean of those
 *  that are on. call: a websocket call. */
export async function climateHistory(call, agendas, day, timeZone) {
  const climate = agendas.filter((a) => a.settings.kind === "climate" && (a.settings.entities || []).length);
  const sources = (a) => [
    ...a.settings.entities,
    ...(a.settings.temperature_sensor ? [a.settings.temperature_sensor] : []),
  ];
  const ids = [...new Set(climate.flatMap(sources))];
  if (!ids.length) return {};
  const res = await call({
    type: "history/history_during_period",
    start_time: new Date(epochOf(day, timeZone)).toISOString(),
    end_time: new Date(epochOf(day + DAY, timeZone)).toISOString(),
    entity_ids: ids,
    minimal_response: false,
    no_attributes: false,
    significant_changes_only: false,
  });
  const out = {};
  for (const agenda of climate) {
    const sensor = agenda.settings.temperature_sensor;
    const rows = sources(agenda)
      .flatMap((id) => (res?.[id] || []).map((row) => [row.lu, id, row]))
      .sort((x, y) => x[0] - y[0]);
    const seen = {};
    let room = null;
    out[agenda.entry_id] = rows.map(([lu, id, row]) => {
      if (id === sensor) room = Number.isFinite(Number(row.s)) && row.s !== "" ? Number(row.s) : null;
      else seen[id] = { s: row.s, a: row.a || seen[id]?.a || {} };
      const devices = Object.values(seen);
      const measured = sensor
        ? room
        : mean(devices.map((d) => d.a.current_temperature).filter((t) => typeof t === "number"));
      // some thermostats give no mode, only a setpoint
      const on = devices.filter(
        (d) => !["off", "unavailable"].includes(d.s) && (d.s !== "unknown" || d.a.temperature != null),
      );
      const setpoint = mean(on.map((d) => d.a.temperature).filter((t) => typeof t === "number"));
      return [wallAt(new Date(lu * 1000), timeZone), measured, setpoint];
    });
  }
  return out;
}

const CALENDAR_COLORS = ["#7986cb", "#4db6ac", "#f06292", "#9575cd", "#4fc3f7", "#aed581", "#ffb74d", "#a1887f"];

/** A colour of its own for a calendar that is not an agenda. */
export function calendarColor(id) {
  const h = [...String(id)].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) >>> 0, 7);
  return CALENDAR_COLORS[h % CALENDAR_COLORS.length];
}

/** Events of calendars that are not agendas over [start, end) (wall minutes), shown for
 *  information: {entity_id: [{start, end, all_day, summary, description, location}]}. */
export async function calendarEvents(hass, ids, start, end, timeZone) {
  const from = encodeURIComponent(new Date(epochOf(start, timeZone)).toISOString());
  const to = encodeURIComponent(new Date(epochOf(end, timeZone)).toISOString());
  const edge = (v) => {
    if (v?.dateTime) return wallAt(new Date(v.dateTime), timeZone);
    return v?.date ? wm(v.date) : null;
  };
  const out = {};
  await Promise.all(
    ids.map(async (id) => {
      try {
        const list = await hass.callApi("GET", `calendars/${id}?start=${from}&end=${to}`);
        out[id] = list
          .map((ev) => ({ ev, s: edge(ev.start), e: edge(ev.end), allDay: Boolean(ev.start?.date) }))
          .filter((x) => x.s != null && x.e != null)
          .map(({ ev, s, e, allDay }) => ({
            start: wall(s),
            // a reminder without duration still needs a little room
            end: wall(Math.max(e, s + (allDay ? DAY : 15))),
            all_day: allDay,
            summary: ev.summary || "",
            description: ev.description || "",
            location: ev.location || "",
          }));
      } catch (_err) {
        // a calendar that cannot be read shows nothing
        out[id] = [];
      }
    }),
  );
  return out;
}

export function fmtDay(m, lang, opts = { weekday: "short", day: "numeric" }) {
  return new Intl.DateTimeFormat(lang, { ...opts, timeZone: "UTC" }).format(new Date(m * 60000));
}

export function fmtRange(start, end, lang) {
  const f = (m, o) => fmtDay(m, lang, o);
  const sameMonth = wallDate(start).slice(0, 7) === wallDate(end).slice(0, 7);
  return sameMonth
    ? `${f(start, { day: "numeric" })} – ${f(end, { day: "numeric", month: "long", year: "numeric" })}`
    : `${f(start, { day: "numeric", month: "short" })} – ${f(end, { day: "numeric", month: "short", year: "numeric" })}`;
}

export function fmtNum(value, T, digits = 1) {
  const n = Number(value);
  const s = Number.isInteger(n) ? String(n) : n.toFixed(digits).replace(/\.?0+$/, "");
  return /^(fr|de|nl)/.test(T._lang) ? s.replace(".", ",") : s;
}

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbHex = (c) => "#" + c.map((v) => pad(Math.round(v).toString(16))).join("");

/** Colour between two hex colours, k in [0, 1]. */
export function mix(a, b, k) {
  const x = hexRgb(a);
  const y = hexRgb(b);
  const t = Math.max(0, Math.min(1, k));
  return rgbHex(x.map((v, i) => v + (y[i] - v) * t));
}

/** Colour along stops [[value, colour], ...] sorted by value. */
export function gradient(stops, value) {
  if (value <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [v1, c1] = stops[i];
    if (value <= v1) {
      const [v0, c0] = stops[i - 1];
      return mix(c0, c1, (value - v0) / (v1 - v0));
    }
  }
  return stops[stops.length - 1][1];
}

export const OFF_COLOR = "#9e9e9e";

// colours offered for an agenda or an event
export const SWATCHES = [
  "#ef6c00",
  "#e53935",
  "#d81b60",
  "#8e24aa",
  "#3949ab",
  "#1e88e5",
  "#00897b",
  "#43a047",
  "#c0ca33",
  "#fdd835",
  "#6d4c41",
  "#546e7a",
];

export function textColor(bg) {
  if (!bg || bg[0] !== "#" || bg.length !== 7) return "#212121";
  const [r, g, b] = hexRgb(bg).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? "#1f1f1f" : "#ffffff";
}

/**
 * Split occurrences into pieces per day, for the week grid.
 * Returns { [dayInMinutes]: [{occ, from, to, first, last}] } where from/to are
 * minutes within the day (0..1440).
 */
export function splitByDay(occs, firstDay, nDays) {
  const out = {};
  for (let i = 0; i < nDays; i++) out[firstDay + i * DAY] = [];
  for (const occ of occs) {
    const s = wm(occ.start);
    const e = wm(occ.end);
    for (let d = dayOf(s); d < e; d += DAY) {
      if (!(d in out)) continue;
      const from = Math.max(s, d) - d;
      const to = Math.min(e, d + DAY) - d;
      if (to > from) out[d].push({ occ, from, to, first: s >= d, last: e <= d + DAY });
    }
  }
  return out;
}

/** Stack overlapping pieces; the latest start goes on top, since it wins. */
export function stack(pieces) {
  const sorted = [...pieces].sort((a, b) => wm(a.occ.start) - wm(b.occ.start) || wm(b.occ.end) - wm(a.occ.end));
  const placed = [];
  for (const p of sorted) {
    const under = placed.filter((q) => q.from < p.to && p.from < q.to);
    p.depth = under.length ? Math.max(...under.map((q) => q.depth)) + 1 : 0;
    placed.push(p);
  }
  return placed;
}

/**
 * Effective timeline of an agenda over [from, to) (wall minutes): the event in
 * charge at each moment, gaps left to the default state.
 * `withState` keeps only events carrying a state (agendas that control devices).
 * Returns [{from, to, occ|null, event|null}].
 */
export function effectiveTimeline(agenda, occs, from, to, withState) {
  const byId = Object.fromEntries(agenda.events.map((e) => [e.id, e]));
  const cuts = new Set([from, to]);
  const spans = occs.map((o) => ({ occ: o, s: wm(o.start), e: wm(o.end), event: byId[o.event_id] }));
  for (const sp of spans) {
    if (sp.s > from && sp.s < to) cuts.add(sp.s);
    if (sp.e > from && sp.e < to) cuts.add(sp.e);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const active = spans.filter((sp) => sp.event && sp.s <= a && a < sp.e);
    const candidates = withState ? active.filter((sp) => sp.event.state) : active;
    let win = null;
    for (const sp of candidates) {
      if (!win || sp.s > win.s || (sp.s === win.s && sp.e - sp.s < win.e - win.s)) win = sp;
    }
    const last = out[out.length - 1];
    if (last && last.occ === (win ? win.occ : null)) last.to = b;
    else out.push({ from: a, to: b, occ: win ? win.occ : null, event: win ? win.event : null });
  }
  return out;
}

/** The states an agenda applies over [from, to) in place of a skipped event, in order. None when
 *  part of it has no state, since the devices then stay as they are, or when the agenda is off. */
export function statesInstead(agenda, occs, from, to) {
  if (!agenda.enabled) return [];
  const states = effectiveTimeline(agenda, occs, from, to, true).map(
    (seg) => (seg.occ ? seg.event.state : agenda.settings.default_state) ?? null,
  );
  return states.includes(null) ? [] : states;
}

/** The group of an agenda, "" when it has none. */
export const groupOf = (agenda) => agenda.settings?.group || "";

/** By name, each group where its own name falls, its agendas together and by name under it. */
export const byGroup = (agendas) =>
  [...agendas].sort((a, b) => {
    const [ga, gb] = [groupOf(a), groupOf(b)];
    return (ga || a.name).localeCompare(gb || b.name) || !!ga - !!gb || a.name.localeCompare(b.name);
  });

export const groupsOf = (agendas) =>
  [...new Set(agendas.map(groupOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** One row per agenda, with a title before each group when they are not all in the same one.
 *  row(agenda, inGroup): inGroup is true under a title, for the row to be set off from the others. */
export function groupedRows(agendas, row, title) {
  const titled = title && new Set(agendas.map(groupOf)).size > 1;
  return agendas
    .map((a, i) => {
      const group = titled && groupOf(a);
      const head = group && (i === 0 || groupOf(agendas[i - 1]) !== group) ? title(group) : "";
      return head + row(a, !!group);
    })
    .join("");
}

export function repeatSummary(event, T, hass) {
  const r = event.repeat || {};
  const lang = T._lang;
  const start = wm(event.start);
  const n = r.interval || 1;
  let text;
  switch (r.freq || "none") {
    case "daily":
      text = n === 1 ? T.every_day : T.every_n_days(n);
      break;
    case "weekly": {
      const days = [...(r.weekdays?.length ? r.weekdays : [weekday(start)])].sort();
      let list;
      if (days.length === 7) list = T.every_day;
      else if (days.join() === "0,1,2,3,4") list = T.mon_fri;
      else if (days.join() === "5,6") list = T.weekend;
      else
        list = weekOrder(days, firstWeekday(hass))
          .map((d) => T.weekdays_long[d])
          .join(", ");
      text = n === 1 ? list : `${T.every_n_weeks(n)} : ${list}`;
      break;
    }
    case "monthly": {
      const what = monthlyLabel(start, r.monthly, T);
      const month = () => fmtDay(start, lang, { month: "long" });
      if (isYearly(r)) text = n === 12 ? T.every_year_on(month(), what) : T.every_n_years_on(n / 12, month(), what);
      else text = n === 1 ? T.every_month_on(what) : T.every_n_months_on(n, what);
      break;
    }
    default: {
      // days added by hand or by add_dates
      const more = (r.include || []).map((d) =>
        fmtDay(wm(d), lang, { weekday: "short", day: "numeric", month: "short" }),
      );
      const day = T.on_day(fmtDay(start, lang, { weekday: "long", day: "numeric", month: "long" }));
      return more.length ? `${day} · ${T.included} : ${more.join(", ")}` : day;
    }
  }
  const extra = [];
  if (r.until) extra.push(T.until_day(fmtDay(wm(r.until), lang, { day: "numeric", month: "short", year: "numeric" })));
  if (r.holidays === "exclude") extra.push(T.except_holidays);
  if (r.holidays === "only") extra.push(T.only_holidays);
  const calendarList = (ids, match) => {
    const texts = r.calendar_texts || {};
    const names = ids.map((id) => `${calendarName(hass, id, T)}${texts[id] ? ` (${texts[id]})` : ""}`);
    const last = names.pop();
    const word = match === "all" ? T.list_and : T.list_or;
    return names.length ? `${names.join(", ")} ${word} ${last}` : last;
  };
  if (r.calendars?.length) {
    const list = calendarList(r.calendars, r.calendar_match);
    extra.push(r.calendar_mode === "only" ? T.only_calendar(list) : T.except_calendar(list));
  }
  if (r.except_calendars?.length) extra.push(T.except_calendar(calendarList(r.except_calendars, r.except_match)));
  if (r.period === "school") extra.push(T.school_only);
  if (r.period === "vacation") extra.push(T.vacation_only);
  if (r.weeks === "even") extra.push(T.even_weeks);
  if (r.weeks === "odd") extra.push(T.odd_weeks);
  const nx = (r.exclude || []).length + (r.include || []).length;
  if (nx) extra.push(T.n_exceptions(nx));
  if (event.conditions?.length) extra.push(T.n_conditions(event.conditions.length));
  return [text, ...extra].join(" · ");
}

/** Every 12 months, or a multiple: the editor offers it as a yearly repetition, stored as monthly. */
export const isYearly = (r) => r.freq === "monthly" && (r.interval || 1) % 12 === 0;

/** A field of the repetition set from the editor, where years are counted in steps of 12 months. */
export function setRepeat(r, key, value) {
  const yearly = isYearly(r);
  if (key === "interval") {
    const n = Math.max(1, Number(value) || 1);
    r.interval = yearly ? 12 * Math.min(n, 30) : n;
  } else if (key === "freq") {
    Object.assign(r, value === "yearly" ? { freq: "monthly", interval: 12 } : { freq: value });
    if (yearly && value !== "yearly") r.interval = 1;
  } else r[key] = value || (key === "until" ? null : value);
}

/** "le 12", "le 2e lundi", "le dernier vendredi", for a monthly repetition starting on `start`. */
export function monthlyLabel(start, mode, T) {
  const d = new Date(start * 60000).getUTCDate();
  const wd = T.weekdays_long[weekday(start)];
  if (mode === "weekday") return T.monthly_modes.weekday(T.ranks[Math.floor((d - 1) / 7)], wd);
  if (mode === "last_weekday") return T.monthly_modes.last_weekday(wd);
  return T.monthly_modes.day(d);
}

/** "coucher du soleil - 15 min, pas avant 17:00" */
export function sunLabel(anchor, T) {
  const off = Number(anchor.offset) || 0;
  const name = T.sun_short[anchor.event] || anchor.event;
  const parts = [off ? `${name} ${off > 0 ? "+" : "-"} ${Math.abs(off)} min` : name];
  if (anchor.not_before) parts.push(`${T.not_before.toLowerCase()} ${anchor.not_before}`);
  if (anchor.not_after) parts.push(`${T.not_after.toLowerCase()} ${anchor.not_after}`);
  return parts.join(", ");
}

/** Beyond a day, the times of an occurrence mean nothing without their days. */
export function longRange(s, e, lang) {
  if (e - s <= DAY) return null;
  const at = (m) => `${fmtDay(m, lang, { weekday: "short", day: "numeric" })} ${wallTime(m)}`;
  return `${at(s)} – ${at(e)}`;
}

export function timeSummary(event, T) {
  if (event.all_day) return T.all_day;
  const s = wm(event.start);
  const e = wm(event.end);
  if (e - s > DAY) {
    const repeats = (event.repeat?.freq || "none") !== "none";
    const opts = repeats ? { weekday: "short" } : { weekday: "short", day: "numeric", month: "short" };
    const from = event.start_sun ? sunLabel(event.start_sun, T) : wallTime(s);
    const to = event.end_sun ? sunLabel(event.end_sun, T) : wallTime(e);
    return `${fmtDay(s, T._lang, opts)} ${from} → ${fmtDay(e, T._lang, opts)} ${to}`;
  }
  const nd = dayOf(e) > dayOf(s) && e - dayOf(e) > 0 ? ` (${T.next_day})` : "";
  const from = event.start_sun ? sunLabel(event.start_sun, T) : wallTime(s);
  const to = event.end_sun ? sunLabel(event.end_sun, T) : wallTime(e) === "00:00" ? "24:00" : wallTime(e);
  return `${from} → ${to}${nd}`;
}

/** ha-selector is lazy-loaded by the frontend; opening a card editor pulls it in. */
let haLoading = null;
/** What takes an agenda off its schedule now: an override, devices set by hand.
 *  `at` formats a wall time. */
export function offSchedule(agenda, T, at) {
  const parts = [];
  if (agenda.override) parts.push(T.override_until(at(agenda.override.until)));
  const ends = Object.values(agenda.holds || {});
  if (ends.length) {
    if (ends.length < (agenda.settings.entities || []).length) parts.push(T.by_hand_n(ends.length));
    else if (ends[0] && ends.every((u) => u === ends[0])) parts.push(T.by_hand_until(at(ends[0])));
    else parts.push(T.by_hand);
  }
  return parts;
}

/** "Paused", with the time it resumes at when it has one. */
export function pausedText(agenda, T) {
  if (!agenda.resume_at) return T.paused;
  const n = wm(agenda.resume_at);
  return T.paused_until(fmtDay(n, T._lang, { weekday: "short", day: "numeric", month: "short" }), wall(n).slice(11));
}

export function loadHaComponents() {
  if (customElements.get("ha-selector")) return Promise.resolve(true);
  if (!haLoading) {
    haLoading = (async () => {
      try {
        const helpers = await window.loadCardHelpers?.();
        const card = await helpers?.createCardElement({ type: "tile", entity: "sun.sun" });
        await card?.constructor?.getConfigElement?.();
      } catch (_err) {
        // fall back to the YAML editor
      }
      await Promise.race([customElements.whenDefined("ha-selector"), new Promise((r) => setTimeout(r, 5000))]);
      return Boolean(customElements.get("ha-selector"));
    })();
  }
  return haLoading;
}
