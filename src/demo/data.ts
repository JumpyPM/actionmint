// The sample program shown in the demo. Everything is fictional. Dates are relative to today,
// so "overdue" and "due this week" always look right whenever someone opens the demo.
import { byDay, dayRange, toReviewEvents, weekStats } from "../lib/time";
import {
  ActionItem,
  AppData,
  DEFAULT_RAG_RULES,
  DEFAULT_TIME_CATEGORIES,
  Deliverable,
  Meeting,
  parseCategories,
  RaiddEntry,
  Settings,
  StatusReport,
  TimeReview,
} from "../lib/types";
import { demoCalendar, demoCategory } from "./calendar";
import { demoCoach } from "./responses";

const pad = (n: number) => String(n).padStart(2, "0");
/** Local date n days from today, YYYY-MM-DD. */
export function day(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const at = (n: number, hour = 10) => new Date(`${day(n)}T${pad(hour)}:00:00`).toISOString();

export const DEMO_TEAM = [
  { id: "t1", name: "Dana Whitfield", email: "dana.whitfield@harborpine.example", role: "COO, program sponsor" },
  { id: "t2", name: "James Okafor", email: "james.okafor@harborpine.example", role: "IT lead" },
  { id: "t3", name: "Lena Fischer", email: "lena.fischer@harborpine.example", role: "Facilities manager" },
  { id: "t4", name: "Raj Patel", email: "raj.patel@harborpine.example", role: "People & internal comms" },
  { id: "t5", name: "Maria Santos", email: "maria.santos@harborpine.example", role: "Finance business partner" },
];

export function demoSettings(): Partial<Settings> {
  return {
    apiKey: "demo", // not a real key: in the demo nothing is sent to Anthropic
    myName: "Alex Morgan",
    myRole: "Program Manager",
    companyName: "Harbor & Pine Co.",
    teamName: "Workplace Operations",
    programName: "Riverside office move",
    programGoal: "Move 180 staff to the Riverside building with no lost working days",
    sponsor: "Dana Whitfield, COO",
    targetDate: day(36),
    health: "at_risk",
    healthNote: "Kitchen fit-out and the internet install both need attention.",
    healthUpdatedAt: day(-3),
    nextMilestone: "IT cutover weekend",
    nextMilestoneDate: day(15),
    teamMembers: DEMO_TEAM,
    ragRules: DEFAULT_RAG_RULES,
    timeCategories: DEFAULT_TIME_CATEGORIES,
  };
}

const NOTES = {
  m1: `Riverside office move – kickoff
Attendees: Dana Whitfield, Alex Morgan, James Okafor, Lena Fischer, Raj Patel, Maria Santos

Dana: Goal is to move all 180 staff to Riverside with no lost working days. Lease on the old office ends in seven weeks.
Decision: move weekend is a Saturday–Sunday, five weeks from today. Least disruption to client work.
Lena: Floor plan draft is ready; needs department heads to confirm by next week. Landlord still has to release the loading bay for the move weekend.
James: The new building has no fibre line yet. The provider says 4–6 weeks. That's tight against the IT cutover.
Alex: Add a dependency to the RAID: internet provider must install the fibre line before IT cutover, owner James.
Raj: I'll collect equipment lists from every team.
Maria: Need removal quotes before we commit budget.`,
  m2: `Riverside move – weekly sync
Attendees: Alex Morgan, James Okafor, Lena Fischer, Raj Patel, Maria Santos

Lena: Floor plan confirmed with all department heads. Removal company booked.
Alex: Log a decision: teams under 10 people move to hot-desking, three-month trial.
James: We're assuming the existing access cards can be re-encoded, not replaced. Will test 20 cards.
Raj: Parking permits for the new site might not be ready for week one. Looking at a nearby car park as a fallback.
Maria: Revised budget forecast will be ready before the steering committee.
James: Still no confirmed install date from the internet provider.`,
  m3: `Fit-out and vendor review
Attendees: Alex Morgan, Lena Fischer, Maria Santos, James Okafor

Maria: Log a decision: we go with Harbor Removals. Best price, insurance included.
Lena: Kitchen contractor has missed their first milestone. Add a risk to the RAID: kitchen may not be finished before move day, owner Lena, review in a week.
Lena: Also the goods lift at Riverside is out of service. Log an issue: goods lift out of service for heavy items, owner Lena.
Alex: Action for Maria: book temporary catering as a fallback.
James: Provider gave a tentative install date but won't confirm it in writing.
Lena: Landlord confirmed the loading bay in writing, so that dependency is closed.`,
  m4: `Steering committee
Attendees: Dana Whitfield, Alex Morgan, Maria Santos, James Okafor

Alex: Overall amber. Move date holds. Kitchen and internet are the two things to watch.
Maria: Furniture is running 6% over. Proposal to reuse 40 existing desks.
James: InfoSec hasn't scheduled the security review for the new building Wi-Fi. Log an issue: Wi-Fi security review not scheduled, owner James, needed in two days.
Dana: I'll call the InfoSec lead if it's not booked by Friday.
Dana: Agree Alex owns a move-week support rota.`,
};

/** Notes for "today's" weekly sync, pre-filled on the New meeting screen in the demo. */
export const DEMO_TODAY_NOTES = `Riverside move – weekly sync
Attendees: Alex Morgan, James Okafor, Lena Fischer, Raj Patel, Maria Santos

James: Good news, the internet provider has confirmed the fibre install in writing for next Thursday. So the escalation is done.
Lena: Kitchen contractor sent a revised schedule. Finish is now three days before move weekend, which is tight.
Lena: Add a risk to the RAID: removal company may not have enough crew for the Sunday, owner Lena, review by Friday.
Alex: Log a decision: we keep the move weekend as planned.
Alex: Action for Raj: send the seating map to all team leads by Friday.
Raj: Someone should book the deep clean of the old office after we leave.
Maria: Furniture overrun is down to 4% after reusing desks.
James: Badge testing should be done by the end of next week.
Raj: Maybe a farewell lunch at the old office?
Next sync: same time next week.`;

function action(
  id: string,
  meetingId: string,
  task: string,
  owner: string,
  due: number | null,
  status: ActionItem["status"],
  priority: ActionItem["priority"],
  extra: Partial<ActionItem> = {},
): ActionItem {
  const created = { m1: -21, m2: -14, m3: -7, m4: -3 }[meetingId] ?? -7;
  return {
    id,
    meetingId,
    task,
    owner,
    dueDate: due == null ? null : day(due),
    priority,
    status,
    sourceQuote: "",
    notes: "",
    createdAt: at(created, 11),
    updatedAt: at(created, 11),
    completedAt: status === "done" ? at(Math.min(-1, (due ?? 0) - 1), 16) : null,
    ...extra,
  };
}

function deliverable(id: string, title: string, description: string, owner: string, due: number, status: Deliverable["status"]): Deliverable {
  return { id, title, description, owner, dueDate: day(due), status, createdAt: at(-21, 11), updatedAt: at(-3, 11) };
}

function entry(
  id: string,
  meetingId: string,
  type: RaiddEntry["type"],
  title: string,
  owner: string,
  severity: RaiddEntry["severity"],
  response: string,
  extra: Partial<RaiddEntry> = {},
): RaiddEntry {
  const created = { m1: -21, m2: -14, m3: -7, m4: -3 }[meetingId] ?? -7;
  return {
    id,
    type,
    title,
    owner,
    dueDate: null,
    severity,
    status: "open",
    response,
    meetingId,
    sourceQuote: "",
    fromCue: false,
    history: [],
    createdAt: at(created, 11),
    updatedAt: at(created, 11),
    ...extra,
  };
}

export function demoData(): AppData {
  const actions: ActionItem[] = [
    action("a1", "m1", "Confirm the final floor plan with department heads", "Lena Fischer", -12, "done", "high", { deliverableId: "d2", durationDays: 3 }),
    action("a2", "m1", "Escalate the fibre line install with the internet provider", "James Okafor", -3, "open", "high", {
      deliverableId: "d1",
      durationDays: 2,
      sourceQuote: "The provider says 4–6 weeks. That's tight against the IT cutover.",
    }),
    action("a3", "m1", "Book the removal company for move weekend", "Lena Fischer", -9, "done", "high", { deliverableId: "d3", durationDays: 2 }),
    action("a13", "m1", "Collect equipment lists from every team", "Raj Patel", -10, "done", "medium"),
    action("a4", "m2", "Send staff FAQ on parking and building access", "Raj Patel", 2, "in_progress", "medium", { deliverableId: "d3", durationDays: 2 }),
    action("a5", "m2", "Prepare revised budget forecast for the steering committee", "Maria Santos", -4, "done", "high"),
    action("a7", "m2", "Test re-encoding of 20 existing access cards", "James Okafor", 9, "open", "high", { deliverableId: "d1", durationDays: 3 }),
    action("a8", "m2", "Plan desk labelling and the seating map", "Raj Patel", 12, "open", "low", { deliverableId: "d2", durationDays: 3 }),
    action("a6", "m3", "Confirm the kitchen fit-out completion date", "Lena Fischer", 4, "blocked", "high", {
      deliverableId: "d2",
      durationDays: 2,
      notes: "Waiting on the contractor's revised schedule.",
      lastNudgedAt: at(-2, 9),
    }),
    action("a11", "m3", "Book temporary catering as a fallback", "Maria Santos", 5, "open", "medium", {
      deliverableId: "d2",
      dependsOn: ["a6"],
      durationDays: 1,
      sourceQuote: "Action for Maria: book temporary catering as a fallback.",
    }),
    action("a9", "m4", "Get InfoSec to schedule the building Wi-Fi security review", "James Okafor", -1, "open", "high", {
      deliverableId: "d1",
      dependsOn: ["a14"],
      durationDays: 4,
      lastNudgedAt: at(-2, 9),
    }),
    action("a10", "m4", "Agree the move-week support rota", "Alex Morgan", 6, "open", "medium", { deliverableId: "d3", dependsOn: ["a12"], durationDays: 2 }),
    action("a12", "m4", "Write the move-day communications plan", "Raj Patel", null, "open", "medium", { deliverableId: "d3", durationDays: 3 }),
    // Added by hand (not from a meeting), to plan the critical path
    action("a14", "", "Fibre line installed and tested by the provider", "James Okafor", 10, "open", "high", { deliverableId: "d1", dependsOn: ["a2"], durationDays: 7 }),
    action("a15", "", "IT cutover dry run", "James Okafor", 14, "open", "high", { deliverableId: "d1", dependsOn: ["a9", "a7"], durationDays: 3 }),
    action("a16", "", "Kitchen fit-out completed and signed off", "Lena Fischer", 22, "open", "high", { deliverableId: "d2", dependsOn: ["a6"], durationDays: 14 }),
    action("a17", "", "Install desk labels and signage", "Raj Patel", 28, "open", "medium", { deliverableId: "d2", dependsOn: ["a8", "a16"], durationDays: 2 }),
    action("a18", "", "Move weekend: pack, move and set up", "Alex Morgan", 36, "open", "high", { deliverableId: "d3", dependsOn: ["a15", "a17", "a10", "a4"], durationDays: 2 }),
  ];

  const raidd: RaiddEntry[] = [
    entry("r7", "m1", "decision", "Move weekend is a Saturday–Sunday, five weeks from kickoff", "Dana Whitfield", "medium", "Least disruption to client work.", { fromCue: false }),
    entry("r2", "m1", "dependency", "Internet provider must install the fibre line before IT cutover", "James Okafor", "high", "Weekly escalation through the account manager.", {
      fromCue: true,
      dueDate: day(10),
      history: [{ date: day(-7), meetingId: "m3", note: "Provider gave a tentative date but won't confirm it in writing." }],
    }),
    entry("r6", "m1", "dependency", "Landlord to release the loading bay for move weekend", "Lena Fischer", "medium", "Asked the building manager.", {
      status: "closed",
      history: [{ date: day(-7), meetingId: "m3", note: "Landlord confirmed the loading bay in writing." }],
      updatedAt: at(-7, 12),
    }),
    entry("r8", "m2", "decision", "Teams under 10 people move to hot-desking (three-month trial)", "Alex Morgan", "medium", "Saves 14 desks.", { fromCue: true }),
    entry("r3", "m2", "assumption", "Existing access cards can be re-encoded rather than replaced", "James Okafor", "medium", "Testing 20 cards before committing.", { dueDate: day(9) }),
    entry("r5", "m2", "risk", "Parking permits for the new site may not be ready for week one", "Raj Patel", "low", "Fallback arrangement with a nearby car park."),
    entry("r9", "m3", "decision", "Go with Harbor Removals as the moving company", "Maria Santos", "medium", "Best price, insurance included.", { fromCue: true }),
    entry("r1", "m3", "risk", "Kitchen may not be finished before move day", "Lena Fischer", "high", "Temporary catering being booked as a fallback.", {
      fromCue: true,
      dueDate: day(0),
      history: [{ date: day(-3), meetingId: "m4", note: "Raised at steering committee; still waiting on the contractor's schedule." }],
    }),
    entry("r4", "m3", "issue", "Goods lift at Riverside is out of service for heavy items", "Lena Fischer", "medium", "Building manager booking an engineer; removal company informed.", { fromCue: true }),
    entry("r10", "m4", "risk", "Furniture budget running 6% over", "Maria Santos", "medium", "Reuse 40 existing desks."),
    entry("r11", "m4", "issue", "Security review for the building Wi-Fi isn't scheduled", "James Okafor", "high", "Dana to call the InfoSec lead if not booked by Friday.", {
      fromCue: true,
      dueDate: day(-1),
    }),
  ];

  const meetingInfo: [string, string, number, string[], string, string | null][] = [
    ["m1", "Riverside office move – kickoff", -21, ["Dana Whitfield", "Alex Morgan", "James Okafor", "Lena Fischer", "Raj Patel", "Maria Santos"],
      "Kicked off the move of 180 staff to the Riverside building. Move weekend set for five weeks out. The fibre line install is the main early dependency, and removal quotes are needed before budget is committed.", "Weekly sync, same time next week"],
    ["m2", "Riverside move – weekly sync", -14, ["Alex Morgan", "James Okafor", "Lena Fischer", "Raj Patel", "Maria Santos"],
      "Floor plan confirmed and removal company booked. Agreed hot-desking for small teams. Access cards should be reusable but need testing; parking permits may be late. Internet install date still not confirmed.", null],
    ["m3", "Fit-out and vendor review", -7, ["Alex Morgan", "Lena Fischer", "Maria Santos", "James Okafor"],
      "Chose Harbor Removals. The kitchen contractor missed a milestone and the goods lift is out of service. Loading bay confirmed. Fallback catering to be booked.", null],
    ["m4", "Steering committee", -3, ["Dana Whitfield", "Alex Morgan", "Maria Santos", "James Okafor"],
      "Status amber: move date holds; kitchen and internet are the watch items. Furniture is 6% over; reuse of desks proposed. Wi-Fi security review is not yet scheduled; the sponsor will escalate if needed.", "Steering committee in two weeks"],
  ];
  const meetings: Meeting[] = meetingInfo.map(([id, title, n, attendees, summary, next]) => ({
    id,
    title,
    date: day(n),
    attendees,
    summary,
    decisions: raidd.filter((e) => e.meetingId === id && e.type === "decision").map((e) => ({ text: e.title, owner: e.owner, context: e.response })),
    risks: raidd
      .filter((e) => e.meetingId === id && e.type !== "decision")
      .map((e) => ({ description: e.title, type: e.type as "risk", severity: e.severity, owner: e.owner, mitigation: e.response || null })),
    openQuestions: id === "m4" ? [{ question: "Who signs off the move-day communications?", owner: "Dana Whitfield" }] : [],
    nextMeeting: next,
    source: "paste",
    rawNotes: NOTES[id as keyof typeof NOTES],
    clarifications:
      id === "m3"
        ? [{ question: "Who owns booking the fallback catering? The notes say \"someone\".", answer: "Maria Santos" }]
        : undefined,
    createdAt: at(n, 12),
  }));

  const deliverables: Deliverable[] = [
    deliverable("d1", "Network and IT ready for cutover", "Fibre live, Wi-Fi security-reviewed, access cards working and a successful dry run.", "James Okafor", 15, "in_progress"),
    deliverable("d2", "Office fit-out ready", "Kitchen finished, desks labelled and the floor plan in place.", "Lena Fischer", 30, "in_progress"),
    deliverable("d3", "Staff moved and settled", "Everyone working from Riverside, with support on hand during move week.", "Alex Morgan", 36, "not_started"),
  ];
  return { meetings, actions, raidd, reports: demoReports(), timeReviews: [demoTimeReview()], deliverables };
}

function demoReports(): StatusReport[] {
  const r1: StatusReport = {
    id: "rep1",
    periodStart: day(-20),
    periodEnd: day(-14),
    audience: "Leadership",
    extraNotes: "",
    createdAt: at(-14, 17),
    updatedAt: at(-14, 17),
    body: {
      overall: { rag: "green", rationale: "Green: on track for the next milestone, no high-priority actions overdue and no open high-impact issues." },
      dimensions: [
        { name: "Schedule", rag: "green", rationale: "Floor plan confirmed and removal company booked ahead of their due dates." },
        { name: "Scope", rag: "green", rationale: "No change to the 180 staff moving." },
        { name: "Resources", rag: "green", rationale: "All workstreams have an owner." },
        { name: "Risks & issues", rag: "green", rationale: "The fibre install is a high-impact dependency, with weekly escalation in place." },
      ],
      headline: "Kickoff complete; floor plan confirmed and removal company booked.",
      summary: "The program kicked off with the move weekend set five weeks out. Floor plans were confirmed with every department head and the removal company is booked. The fibre line install is the main dependency to watch.",
      accomplishments: ["Floor plan confirmed with all department heads (Lena Fischer)", "Removal company booked (Lena Fischer)", "Equipment lists collected from every team (Raj Patel)"],
      next_period: ["Revised budget forecast for the steering committee (Maria Santos)", "Test 20 access cards (James Okafor)"],
      risks_issues: ["Fibre line install not yet dated: high impact, owner James Okafor, weekly escalation"],
      decisions: ["Move weekend is a Saturday–Sunday, five weeks from kickoff", "Hot-desking for teams under 10 people"],
      asks: [],
      data_gaps: [],
    },
  };
  const r2: StatusReport = {
    id: "rep2",
    periodStart: day(-13),
    periodEnd: day(-7),
    audience: "Leadership",
    extraNotes: "Furniture forecast 6% over.",
    createdAt: at(-7, 17),
    updatedAt: at(-7, 17),
    body: {
      overall: {
        rag: "amber",
        rationale: "Amber rule: an open high-impact risk (kitchen fit-out) has only a fallback mitigation, and the next milestone depends on an unconfirmed internet install.",
      },
      dimensions: [
        { name: "Schedule", rag: "amber", rationale: "Kitchen contractor missed a milestone; internet install date still unconfirmed." },
        { name: "Scope", rag: "green", rationale: "No scope changes." },
        { name: "Resources", rag: "green", rationale: "Harbor Removals contracted; no staffing gaps." },
        { name: "Risks & issues", rag: "amber", rationale: "Kitchen risk raised (high impact); goods lift out of service." },
      ],
      headline: "Move date holds, but the kitchen fit-out and internet install need attention.",
      summary: "Status moves from Green to Amber. Harbor Removals is contracted and the loading bay is confirmed, but the kitchen contractor missed a milestone and the internet provider still won't confirm the install date in writing. Furniture is forecast 6% over budget.",
      accomplishments: ["Harbor Removals chosen and contracted (Maria Santos)", "Loading bay confirmed by the landlord (Lena Fischer)", "Revised budget forecast prepared (Maria Santos)"],
      next_period: ["Confirm kitchen completion date (Lena Fischer)", "Book fallback catering (Maria Santos)", "Escalate fibre install (James Okafor)"],
      risks_issues: ["Kitchen may not finish before move day: high impact, owner Lena Fischer; fallback catering", "Goods lift out of service: medium, owner Lena Fischer; engineer being booked"],
      decisions: ["Go with Harbor Removals"],
      asks: ["Sponsor: be ready to escalate with the kitchen contractor if the revised schedule slips"],
      data_gaps: [],
    },
  };
  return [r2, r1];
}

function demoTimeReview(): TimeReview {
  const from = day(-7);
  const to = day(-1);
  const categories = parseCategories(DEFAULT_TIME_CATEGORIES);
  const events = toReviewEvents(demoCalendar(new Date(from + "T00:00:00"), new Date(to + "T23:59:59")));
  events.forEach((e) => (e.category = demoCategory(e.subject, e.attendees)));
  const next = toReviewEvents(demoCalendar(new Date(day(0) + "T00:00:00"), new Date(day(6) + "T23:59:59")), 1000);
  const nextWeekByDay = byDay(next, dayRange(day(0), day(6)));
  return {
    id: "time1",
    periodStart: from,
    periodEnd: to,
    categories,
    events,
    nextWeekByDay,
    body: demoCoach(weekStats(events, dayRange(from, to), categories), events, nextWeekByDay),
    createdAt: at(-1, 17),
  };
}
