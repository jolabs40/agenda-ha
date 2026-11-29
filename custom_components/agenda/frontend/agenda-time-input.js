const TIME_PATTERN = "(?:[01][0-9]|2[0-3]):[0-5][0-9]";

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
  return `<input type="text" class="inp time-text" pattern="${TIME_PATTERN}" maxlength="5" placeholder="HH:MM"${requiredAttribute} data-time ${field}>`;
}
