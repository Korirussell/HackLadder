import type { Counted } from "./counts";

export function count(event: Counted) {
  if (navigator.webdriver) return;
  navigator.sendBeacon?.("/api/count", event);
}
