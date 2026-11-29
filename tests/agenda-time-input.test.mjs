import assert from "node:assert/strict";
import test from "node:test";
import { isHomeAssistantMacApp, renderTimeInput } from "../custom_components/agenda/frontend/agenda-time-input.js";

const macCompanionUserAgent =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) Home Assistant/2026.10.3 (io.robbie.HomeAssistant) Mobile/HomeAssistant, like Safari";
const touchCompanionUserAgent =
  "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) Home Assistant/2026.10.3 (io.robbie.HomeAssistant) Mobile/HomeAssistant, like Safari";
const escapeHtml = (value) => String(value);

const markupFor = (userAgent, maxTouchPoints) =>
  renderTimeInput({
    isMacApp: isHomeAssistantMacApp(userAgent, maxTouchPoints),
    attribute: "w",
    key: "t1",
    value: "08:15",
    required: true,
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
