import assert from "node:assert/strict";
import test from "node:test";
import {
  areEventTimesValid,
  canChangeSunAnchor,
  canUseSunAnchor,
  isHomeAssistantMacApp,
  isValidTime,
  renderTimeInput,
  shouldDeferWhenRerender,
  timeFieldKey,
} from "../custom_components/agenda/frontend/agenda-time-input.js";

const macCompanionUserAgent =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) Home Assistant/2026.10.3 (io.robbie.HomeAssistant) Mobile/HomeAssistant, like Safari";
const touchCompanionUserAgent =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Home Assistant/2026.10.3 (io.robbie.HomeAssistant) Mobile/HomeAssistant, like Safari";
const escapeHtml = (value) => String(value);

const markupFor = (userAgent, maxTouchPoints, value = "08:15", required = true) =>
  renderTimeInput({
    isMacApp: isHomeAssistantMacApp(userAgent, maxTouchPoints),
    attribute: "w",
    key: "t1",
    value,
    required,
    escapeHtml,
  });

test("uses validated text entry in the Home Assistant Mac app", () => {
  const markup = markupFor(macCompanionUserAgent, 0);

  assert.match(markup, /^<input type="text"/);
  assert.match(markup, /pattern="\(\?:\[01\]\[0-9\]\|2\[0-3\]\):\[0-5\]\[0-9\]"/);
  assert.match(markup, /required data-time data-w="t1" value="08:15"/);
});

test("keeps native time controls in browsers and touch Companion apps", () => {
  assert.match(markupFor("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 0), /^<input type="time"/);
  assert.match(markupFor(touchCompanionUserAgent, 5), /^<input type="time"/);
});

test("validates 24-hour times and hidden fallbacks for Mac app saves", () => {
  assert.equal(isValidTime("08:15"), true);
  assert.equal(isValidTime("23:59"), true);
  assert.equal(isValidTime("0815"), false);
  assert.equal(isValidTime("09:15 PM"), false);
  assert.equal(isValidTime("24:00"), false);
  assert.equal(
    areEventTimesValid({ isMacApp: true, allDay: false, start: "0815", end: "09:00" }),
    false,
  );
  assert.equal(
    areEventTimesValid({ isMacApp: true, allDay: false, start: "08:15", end: "09:00", sunBounds: ["", "09:30"] }),
    true,
  );
  assert.equal(
    areEventTimesValid({ isMacApp: true, allDay: false, start: "08:15", end: "09:00", sunBounds: ["09:15 PM"] }),
    false,
  );
  assert.equal(
    areEventTimesValid({ isMacApp: false, allDay: false, start: "0815", end: "09:00" }),
    true,
  );
  assert.equal(
    areEventTimesValid({ isMacApp: true, allDay: true, start: "0815", end: "09:00" }),
    true,
  );
});

test("leaves malformed pastes intact for pattern validation", () => {
  const markup = markupFor(macCompanionUserAgent, 0, "09:15 PM");

  assert.match(markup, /value="09:15 PM"/);
  assert.doesNotMatch(markup, /maxlength=/);
});

test("keeps optional sun bounds empty", () => {
  const markup = markupFor(macCompanionUserAgent, 0, "", false);

  assert.match(markup, /data-time data-w="t1" value=""/);
  assert.doesNotMatch(markup, / required /);
});

test("defers rerendering a Mac event section only when a time field has focus", () => {
  const focusedTime = { matches: (selector) => selector === "input[data-time]" };
  const focusedOther = { matches: () => false };
  const outside = {};
  const section = { contains: (element) => element === focusedTime || element === focusedOther };

  assert.equal(shouldDeferWhenRerender(true, section, focusedTime), true);
  assert.equal(shouldDeferWhenRerender(true, section, focusedOther), false);
  assert.equal(shouldDeferWhenRerender(true, section, outside), false);
  assert.equal(shouldDeferWhenRerender(true, section, outside, true), true);
  assert.equal(shouldDeferWhenRerender(false, section, focusedTime), false);
  assert.equal(shouldDeferWhenRerender(false, section, outside, true), false);
});

test("requires a valid fixed fallback before selecting a sun anchor in the Mac app", () => {
  assert.equal(canUseSunAnchor(true, "09:00"), true);
  assert.equal(canUseSunAnchor(true, "9:00"), false);
  assert.equal(canUseSunAnchor(true, ""), false);
  assert.equal(canUseSunAnchor(false, "9:00"), true);
});

test("blocks solar offset changes while a Mac time bound is invalid", () => {
  assert.equal(canChangeSunAnchor(true, ["", "09:30"]), true);
  assert.equal(canChangeSunAnchor(true, ["bad"]), false);
  assert.equal(canChangeSunAnchor(false, ["bad"]), true);
});

test("maps start and end controls to their draft fields", () => {
  assert.equal(timeFieldKey("start"), "t1");
  assert.equal(timeFieldKey("end"), "t2");
});
