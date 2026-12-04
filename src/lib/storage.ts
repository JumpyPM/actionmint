import { AppData, DEFAULT_SETTINGS, Meeting, RaiddEntry, Settings } from "./types";
import { isDemo } from "./mode";
import { demoData, demoSettings } from "../demo/data";

const OWN_DATA_KEY = "actionmint:data:v1";
const OWN_SETTINGS_KEY = "actionmint:settings:v1";
const DEMO_DATA_KEY = "actionmint:demo:data:v1";
const DEMO_SETTINGS_KEY = "actionmint:demo:settings:v1";
const dataKey = () => (isDemo() ? DEMO_DATA_KEY : OWN_DATA_KEY);

/** Clears the demo so it starts fresh with today's dates. */
export function resetDemo() {
  localStorage.removeItem(DEMO_DATA_KEY);
  localStorage.removeItem(DEMO_SETTINGS_KEY);
}
const SESSION_KEY = "actionmint:apikey"; // key kept only for this tab unless "remember" is on

export function loadData(): AppData {
  try {
    const raw = localStorage.getItem(dataKey());
    if (!raw && isDemo()) return demoData();
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppData>;
      return normalizeData(parsed);
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return { meetings: [], actions: [], raidd: [], reports: [], timeReviews: [], deliverables: [] };
}

/** Fills in missing parts of saved data. Older versions had no RAIDD log: build one from past meetings. */
export function normalizeData(parsed: Partial<AppData>): AppData {
  const meetings = parsed.meetings ?? [];
  const raidd = parsed.raidd ?? [...meetings].reverse().flatMap(raiddFromMeeting);
  const actions = (parsed.actions ?? []).map((a) => ({ ...a, dependsOn: a.dependsOn ?? [], deliverableId: a.deliverableId ?? null }));
  return { meetings, actions, raidd, reports: parsed.reports ?? [], timeReviews: parsed.timeReviews ?? [], deliverables: parsed.deliverables ?? [] };
}

/** RAIDD entries for the risks and decisions stored on a meeting (used to migrate older data). */
function raiddFromMeeting(m: Meeting): RaiddEntry[] {
  const at = m.createdAt;
  const base = { meetingId: m.id, sourceQuote: "", fromCue: false, history: [], createdAt: at, updatedAt: at, dueDate: null };
  return [
    ...m.risks.map((r) => ({
      ...base,
      id: uid(),
      type: r.type,
      title: r.description,
      owner: r.owner,
      severity: r.severity,
      status: "open" as const,
      response: r.mitigation ?? "",
    })),
    ...m.decisions.map((d) => ({
      ...base,
      id: uid(),
      type: "decision" as const,
      title: d.text,
      owner: d.owner,
      severity: "medium" as const,
      status: "open" as const,
      response: d.context,
    })),
  ];
}

export function saveData(data: AppData): void {
  localStorage.setItem(dataKey(), JSON.stringify(data));
}

export function loadSettings(): Settings {
  let s: Settings = { ...DEFAULT_SETTINGS };
  if (isDemo()) {
    const raw = localStorage.getItem(DEMO_SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...demoSettings(), ...(raw ? (JSON.parse(raw) as Partial<Settings>) : {}) };
  }
  try {
    const raw = localStorage.getItem(OWN_SETTINGS_KEY);
    if (raw) s = { ...s, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* ignore */
  }
  if (!s.rememberKey) s.apiKey = sessionStorage.getItem(SESSION_KEY) ?? "";
  // Older versions kept team members as a plain list of names: turn them into directory entries.
  if (!s.teamMembers?.length && s.team.trim()) {
    s.teamMembers = s.team
      .split("\n")
      .map((n) => n.trim())
      .filter(Boolean)
      .map((name) => ({ id: uid(), name, email: "", role: "" }));
    s.team = "";
  }
  s.teamMembers ??= [];
  return s;
}

export function saveSettings(s: Settings): void {
  if (isDemo()) {
    localStorage.setItem(DEMO_SETTINGS_KEY, JSON.stringify(s));
    return;
  }
  const { apiKey, ...rest } = s;
  if (s.rememberKey) {
    localStorage.setItem(OWN_SETTINGS_KEY, JSON.stringify({ ...rest, apiKey }));
    sessionStorage.removeItem(SESSION_KEY);
  } else {
    localStorage.setItem(OWN_SETTINGS_KEY, JSON.stringify({ ...rest, apiKey: "" }));
    if (apiKey) sessionStorage.setItem(SESSION_KEY, apiKey);
    else sessionStorage.removeItem(SESSION_KEY);
  }
}

export function uid(): string {
  return crypto.randomUUID();
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
