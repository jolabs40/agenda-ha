const TIME_PATTERN = "(?:[01][0-9]|2[0-3]):[0-5][0-9]";
const TIME_RE = new RegExp(`^(?:${TIME_PATTERN})$`);

export function isValidTime(value) {
  return TIME_RE.test(value);
}

export function areEventTimesValid({ isMacApp, allDay, start, end, sunBounds = [] }) {
  if (!isMacApp || allDay) return true;
  return (
    isValidTime(start) &&
    isValidTime(end) &&
    sunBounds.every((time) => !time || isValidTime(time))
  );
}
export function canUseSunAnchor(isMacApp, fallbackTime) {
  return !isMacApp || isValidTime(fallbackTime);
}
export function canChangeSunAnchor(isMacApp, bounds) {
  return !isMacApp || bounds.every((time) => !time || isValidTime(time));
}

export function timeFieldKey(which) {
  return which === "start" ? "t1" : "t2";
}

export function shouldDeferWhenRerender(isMacApp, section, activeElement, pointerDown = false) {
  return isMacApp && (pointerDown || (section.contains(activeElement) && activeElement.matches("input[data-time]")));
}

export function isHomeAssistantMacApp(userAgent, maxTouchPoints) {
  return (
    userAgent.includes("Mobile/HomeAssistant") &&
    userAgent.includes("Macintosh") &&
    maxTouchPoints === 0
  );
}

export function renderTimeInput({ isMacApp, attribute, key, value, required = false, escapeHtml }) {
  const field = `data-${attribute}="${escapeHtml(key)}" value="${escapeHtml(value)}"`;
  if (!isMacApp) return `<input type="time" class="inp" step="300" ${field}>`;

  const requiredAttribute = required ? " required" : "";
  return `<input type="text" class="inp time-text" pattern="${TIME_PATTERN}" placeholder="HH:MM"${requiredAttribute} data-time ${field}>`;
}
