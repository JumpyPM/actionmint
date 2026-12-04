export type Priority = "high" | "medium" | "low";
export type ActionStatus = "open" | "in_progress" | "blocked" | "done";

export interface ActionItem {
  id: string;
  meetingId: string;
  task: string;
  owner: string | null;
  dueDate: string | null; // YYYY-MM-DD
  priority: Priority;
  status: ActionStatus;
  sourceQuote: string;
  notes: string;
  lastNudgedAt?: string | null; // when a check-in or unblock email about it was last drafted or sent
  createdAt: string;
  updatedAt: string;
}

export interface Decision {
  text: string;
  owner: string | null;
  context: string;
}

export interface Risk {
  description: string;
  type: "risk" | "assumption" | "issue" | "dependency";
  severity: Priority;
  owner: string | null;
  mitigation: string | null;
}

export interface OpenQuestion {
  question: string;
  owner: string | null;
}

export interface Meeting {
  id: string;
  title: string;
  date: string | null; // YYYY-MM-DD
  attendees: string[];
  summary: string;
  decisions: Decision[];
  risks: Risk[];
  openQuestions: OpenQuestion[];
  nextMeeting: string | null;
  source: "paste" | "file" | "outlook-event" | "outlook-email";
  rawNotes: string;
  createdAt: string;
}

export interface Settings {
  apiKey: string;
  rememberKey: boolean;
  model: string;
  effort: "low" | "medium" | "high";
  team: string; // legacy: one name per line (migrated into teamMembers)
  teamMembers: TeamMember[];
  msClientId: string;
  msAuthority: string;
  myName: string;
  theme: "system" | "light" | "dark";
  // Program profile, shown in the app and given to Claude as context
  companyName: string;
  myRole: string;
  teamName: string;
  programName: string;
  programGoal: string;
  sponsor: string;
  targetDate: string; // YYYY-MM-DD
  health: "" | "on_track" | "at_risk" | "off_track";
  nextMilestone: string;
  nextMilestoneDate: string; // YYYY-MM-DD
}

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

export type RaiddType = "risk" | "assumption" | "issue" | "dependency" | "decision";
export type RaiddStatus = "open" | "closed";

/** One entry in the combined RAIDD log (Risks, Assumptions, Issues, Dependencies, Decisions). */
export interface RaiddEntry {
  id: string;
  type: RaiddType;
  title: string;
  owner: string | null;
  dueDate: string | null; // YYYY-MM-DD
  severity: Priority; // impact; not shown for decisions
  status: RaiddStatus; // for decisions, "closed" means superseded
  response: string; // mitigation, validation plan, resolution or rationale
  meetingId: string | null; // meeting where it was first raised (null when added by hand)
  sourceQuote: string;
  fromCue: boolean; // dictated explicitly in the meeting ("add a risk…")
  history: { date: string; meetingId: string | null; note: string }[];
  createdAt: string;
  updatedAt: string;
}

export const RAIDD_LABEL: Record<RaiddType, { one: string; many: string }> = {
  risk: { one: "Risk", many: "Risks" },
  assumption: { one: "Assumption", many: "Assumptions" },
  issue: { one: "Issue", many: "Issues" },
  dependency: { one: "Dependency", many: "Dependencies" },
  decision: { one: "Decision", many: "Decisions" },
};
export const RAIDD_TYPES = Object.keys(RAIDD_LABEL) as RaiddType[];

export interface AppData {
  meetings: Meeting[];
  actions: ActionItem[];
  raidd: RaiddEntry[];
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  rememberKey: false,
  model: "claude-opus-5-5",
  effort: "medium",
  team: "",
  teamMembers: [],
  msClientId: "",
  msAuthority: "https://login.microsoftonline.com/common",
  myName: "",
  theme: "system",
  companyName: "",
  myRole: "",
  teamName: "",
  programName: "",
  programGoal: "",
  sponsor: "",
  targetDate: "",
  health: "",
  nextMilestone: "",
  nextMilestoneDate: "",
};

export const HEALTH_LABEL: Record<Exclude<Settings["health"], "">, string> = {
  on_track: "On track",
  at_risk: "At risk",
  off_track: "Off track",
};

/** True when the person has filled in any part of their program profile. */
export function hasProgram(s: Settings): boolean {
  return !!(s.programName || s.companyName || s.teamName);
}

const norm = (x: string) => x.toLowerCase().replace(/[^a-z\s]/g, "").trim();

/**
 * Finds the team member an action owner refers to: an exact name match, or a unique first-name match
 * (so "Lena" finds "Lena Fischer").
 */
export function findMember(members: TeamMember[], owner: string | null): TeamMember | undefined {
  if (!owner) return undefined;
  const o = norm(owner);
  const exact = members.find((m) => norm(m.name) === o);
  if (exact) return exact;
  const first = o.split(/\s+/)[0];
  const byFirst = members.filter((m) => norm(m.name).split(/\s+/)[0] === first);
  return byFirst.length === 1 ? byFirst[0] : undefined;
}
