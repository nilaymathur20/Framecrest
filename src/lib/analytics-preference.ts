export const analyticsCookie = "framecrest_analytics";
export const analyticsPreferenceEvent = "framecrest:analytics-preference";

export function analyticsPreference() {
  const value = document.cookie.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(analyticsCookie + "="))?.split("=")[1];
  return value === "allow" || value === "deny" ? value : null;
}

export function analyticsPrivacySignal() {
  return navigator.doNotTrack === "1" ||
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}
