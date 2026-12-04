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
  type: "risk" | "issue" | "dependency";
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
  team: string; // one name per line, used to normalise owners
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

export interface AppData {
  meetings: Meeting[];
  actions: ActionItem[];
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  rememberKey: false,
  model: "claude-opus-5-5",
  effort: "medium",
  team: "",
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
