// Which world the app is showing: the built-in demo (sample data, no API calls) or the visitor's own data.
// Demo and own data are stored under different keys, so they never mix.
export type Mode = "demo" | "own";
const MODE_KEY = "actionmint:mode";

export function getMode(): Mode | null {
  const m = localStorage.getItem(MODE_KEY);
  if (m === "demo" || m === "own") return m;
  return null;
}

/** True when this browser already holds the person's own ActionMint data. */
export const hasOwnData = () => !!(localStorage.getItem("actionmint:data:v1") || localStorage.getItem("actionmint:settings:v1"));

export const isDemo = () => getMode() === "demo";

/** Switches mode and reloads, so every part of the app reads the right data. */
export function switchMode(m: Mode | null) {
  if (m) localStorage.setItem(MODE_KEY, m);
  else localStorage.removeItem(MODE_KEY);
  window.location.hash = "";
  window.location.reload();
}

/** Simulated wait so the demo feels like the real thing. */
export const demoDelay = (ms = 900) => new Promise((r) => setTimeout(r, ms));
