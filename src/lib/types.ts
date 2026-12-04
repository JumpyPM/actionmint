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
  completedAt?: string | null; // when it was marked done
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
  clarifications?: { question: string; answer: string }[];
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
  ragRules: string; // how to rate Red / Amber / Green, used for status reports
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

export type Rag = "green" | "amber" | "red";
export const RAG_LABEL: Record<Rag, string> = { green: "Green", amber: "Amber", red: "Red" };
export const RAG_TO_HEALTH: Record<Rag, Settings["health"]> = { green: "on_track", amber: "at_risk", red: "off_track" };

export interface ReportBody {
  overall: { rag: Rag; rationale: string };
  dimensions: { name: string; rag: Rag; rationale: string }[];
  headline: string;
  summary: string;
  accomplishments: string[];
  next_period: string[];
  risks_issues: string[];
  decisions: string[];
  asks: string[];
  data_gaps: string[];
}

export interface StatusReport {
  id: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string; // YYYY-MM-DD
  audience: string;
  extraNotes: string;
  body: ReportBody;
  createdAt: string;
  updatedAt: string;
}

export interface AppData {
  meetings: Meeting[];
  actions: ActionItem[];
  raidd: RaiddEntry[];
  reports: StatusReport[];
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
  ragRules: "", // filled from DEFAULT_RAG_RULES below
};

export const DEFAULT_RAG_RULES = `Overall status is the worst of the dimensions below, unless the rationale explains otherwise.

Green: on track for the next milestone and the target date; no high-priority action overdue; no open high-impact issue.

Amber, if any of these is true:
- a high-priority action is overdue by up to 7 days
- more than 20% of open actions are overdue
- an open high-impact risk has no mitigation
- the next milestone is at risk but the team can recover without leadership help

Red, if any of these is true:
- the next milestone or target date will be missed without intervention
- an open high-impact issue has no resolution plan
- an action on the critical path has been blocked for more than 7 days
- a decision or help from leadership is needed now

Dimensions to rate: Schedule, Scope, Resources, Risks & issues.`;
DEFAULT_SETTINGS.ragRules = DEFAULT_RAG_RULES;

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
