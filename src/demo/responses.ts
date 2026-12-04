// Stand-ins for Claude in the demo. They are built from the demo's current data where they can,
// so check-ins and reports reflect edits the visitor makes. Nothing here calls any API.
import type { CheckIns, Extraction, FollowUp } from "../lib/claude";
import { formatDate } from "../lib/dates";
import { isMeeting, weekStats } from "../lib/time";
import {
  ActionItem,
  Meeting,
  RaiddEntry,
  ReportBody,
  ReviewEvent,
  Settings,
  TimeReviewBody,
} from "../lib/types";

const pad = (n: number) => String(n).padStart(2, "0");
function day(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const todayIso = () => day(0);
const first = (name: string | null) => (name ?? "").split(" ")[0] || "there";
const fmt = (h: number) => `${h % 1 === 0 ? h : h.toFixed(1)}h`;

// ---------- New meeting ----------

export function demoExtraction(
  openActions: ActionItem[],
  raidd: RaiddEntry[],
  clarifications: { question: string; answer: string }[] = [],
): Extraction {
  const answered = (start: string) => clarifications.find((c) => c.question.startsWith(start))?.answer;
  const cleanOwner = answered("Who should book the deep clean");
  const lunch = answered("Is the farewell lunch");
  const overrun = answered("Has Finance approved");
  const hasAction = (id: string) => openActions.some((a) => a.id === id);
  const hasEntry = (id: string) => raidd.some((e) => e.id === id && e.status === "open");

  const actionItems: Extraction["action_items"] = [
    {
      task: "Send the seating map to all team leads",
      owner: "Raj Patel",
      due_date: nextWeekday(5),
      priority: "medium",
      source_quote: "Action for Raj: send the seating map to all team leads by Friday.",
      confidence: "high",
      from_cue: true,
    },
    {
      task: "Book the deep clean of the old office after move weekend",
      owner: cleanOwner ?? null,
      due_date: null,
      priority: "medium",
      source_quote: "Someone should book the deep clean of the old office after we leave.",
      confidence: "medium",
      from_cue: false,
    },
  ];
  if (!lunch || !/no|idea|drop/i.test(lunch))
    actionItems.push({
      task: "Organise a farewell lunch at the old office",
      owner: "Raj Patel",
      due_date: null,
      priority: "low",
      source_quote: "Maybe a farewell lunch at the old office?",
      confidence: lunch ? "high" : "low",
      from_cue: false,
    });

  const questions: Extraction["clarifying_questions"] = clarifications.length
    ? []
    : [
        {
          question: 'Who should book the deep clean of the old office? The notes say "someone".',
          target_type: "action",
          target_index: 1,
          field: "owner",
          options: [
            { label: "Lena Fischer", value: "Lena Fischer" },
            { label: "Raj Patel", value: "Raj Patel" },
            { label: "Alex Morgan", value: "Alex Morgan" },
          ],
        },
        {
          question: "Is the farewell lunch a real plan, or just an idea?",
          target_type: "action",
          target_index: 2,
          field: "keep",
          options: [
            { label: "Keep it", value: "keep" },
            { label: "Just an idea", value: "drop" },
          ],
        },
        {
          question: "Has Finance approved the remaining 4% furniture overrun?",
          target_type: "none",
          target_index: null,
          field: "other",
          options: [
            { label: "Yes, approved", value: "Yes, approved by Finance" },
            { label: "Not yet", value: "Not yet approved" },
          ],
        },
      ];

  return {
    title: "Riverside move – weekly sync",
    meeting_date: todayIso(),
    attendees: ["Alex Morgan", "James Okafor", "Lena Fischer", "Raj Patel", "Maria Santos"],
    summary:
      "The internet provider confirmed the fibre install in writing, closing the escalation. The kitchen contractor's revised schedule finishes three days before move weekend, which is tight. Move weekend stays as planned. Furniture overrun is down to 4% after reusing desks" +
      (overrun ? ` (${overrun.toLowerCase()})` : "") +
      ".",
    decisions: [
      {
        text: "Keep move weekend as planned",
        owner: "Alex Morgan",
        context: "Revised kitchen schedule still finishes before the move.",
        source_quote: "Log a decision: we keep the move weekend as planned.",
        from_cue: true,
      },
      ...(overrun && /yes|approved/i.test(overrun) && !/not/i.test(overrun)
        ? [
            {
              text: "Finance approved the remaining 4% furniture overrun",
              owner: "Maria Santos",
              context: "Confirmed when reviewing these notes.",
              source_quote: "Furniture overrun is down to 4% after reusing desks.",
              from_cue: false,
            },
          ]
        : []),
    ],
    action_items: actionItems,
    risks: [
      {
        description: "Removal company may not have enough crew for the Sunday",
        type: "risk",
        severity: "high",
        owner: "Lena Fischer",
        due_date: nextWeekday(5),
        mitigation: "Ask Harbor Removals to confirm crew numbers in writing",
        source_quote: "Add a risk to the RAID: removal company may not have enough crew for the Sunday, owner Lena, review by Friday.",
        from_cue: true,
      },
    ],
    open_questions: [],
    updates_to_existing: hasAction("a2")
      ? [{ id: "a2", new_status: "done", evidence: "the internet provider has confirmed the fibre install in writing for next Thursday. So the escalation is done." }]
      : [],
    raidd_updates: [
      ...(hasEntry("r2")
        ? [{
            id: "r2",
            new_status: "closed" as const,
            new_severity: null,
            new_owner: null,
            new_due_date: null,
            note: "Fibre install confirmed in writing for next Thursday.",
            evidence: "the internet provider has confirmed the fibre install in writing",
            from_cue: false,
          }]
        : []),
      ...(hasEntry("r1")
        ? [{
            id: "r1",
            new_status: null,
            new_severity: null,
            new_owner: null,
            new_due_date: day(14),
            note: "Revised schedule finishes three days before move weekend; review again before then.",
            evidence: "Finish is now three days before move weekend, which is tight.",
            from_cue: false,
          }]
        : []),
      ...(hasEntry("r10")
        ? [{
            id: "r10",
            new_status: null,
            new_severity: "low" as const,
            new_owner: null,
            new_due_date: null,
            note: "Overrun reduced from 6% to 4% after reusing desks.",
            evidence: "Furniture overrun is down to 4% after reusing desks.",
            from_cue: false,
          }]
        : []),
    ],
    next_meeting: "Same time next week",
    clarifying_questions: questions,
  };
}

/** Date of the next given weekday (1 Monday … 5 Friday), at least 2 days away. */
function nextWeekday(dow: number): string {
  for (let n = 2; n < 10; n++) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    if (d.getDay() === dow) return day(n);
  }
  return day(7);
}

// ---------- Follow-up email ----------

export function demoFollowUp(settings: Settings, meeting: Meeting, actions: ActionItem[]): FollowUp {
  const lines = [
    "Hi all,",
    "",
    `Thanks for joining ${meeting.title}${meeting.date ? ` on ${formatDate(meeting.date)}` : ""}. A quick recap:`,
    "",
    meeting.summary,
    "",
  ];
  if (meeting.decisions.length) {
    lines.push("Decisions");
    meeting.decisions.forEach((d) => lines.push(`- ${d.text}`));
    lines.push("");
  }
  if (actions.length) {
    lines.push("Actions");
    actions.forEach((a) => lines.push(`- ${a.owner ?? "Unassigned"}: ${a.task}${a.dueDate ? ` (${formatDate(a.dueDate)})` : ""}`));
    lines.push("");
  }
  if (meeting.nextMeeting) lines.push(`Next meeting: ${meeting.nextMeeting}`, "");
  lines.push("Thanks,", settings.myName, [settings.myRole, settings.teamName].filter(Boolean).join(", "));
  return { subject: `Recap and actions: ${meeting.title}`, body: lines.join("\n") };
}

// ---------- Check-ins ----------

export function demoCheckIns(settings: Settings, actions: ActionItem[]): CheckIns {
  const today = todayIso();
  const open = actions.filter((a) => a.status !== "done" && a.owner);
  const soon = (a: ActionItem) => a.status === "blocked" || (!!a.dueDate && a.dueDate <= day(7));
  const attention = open.filter(soon);
  const at_risk = attention
    .filter((a) => a.status === "blocked" || (a.dueDate && a.dueDate < today) || a.priority === "high")
    .slice(0, 5)
    .map((a) => ({
      action_id: a.id,
      level: (a.status === "blocked" || (a.dueDate && a.dueDate < today) ? "high" : "medium") as "high" | "medium",
      reason:
        a.status === "blocked"
          ? `Blocked${a.notes ? `: ${a.notes.replace(/\.$/, "")}` : ""}, and due ${formatDate(a.dueDate)}.`
          : a.dueDate && a.dueDate < today
            ? `Overdue since ${formatDate(a.dueDate)} and marked high priority.`
            : `High priority and due ${formatDate(a.dueDate)}.`,
    }));
  const owners = [...new Set(attention.map((a) => a.owner!))].filter((o) => o !== settings.myName);
  const owner_emails = owners.map((owner) => {
    const mine = attention.filter((a) => a.owner === owner);
    const overdue = mine.some((a) => a.dueDate && a.dueDate < today);
    const list = mine.map(
      (a, i) =>
        `${i + 1}. ${a.task} (${a.status === "blocked" ? "blocked, " : ""}${a.dueDate ? (a.dueDate < today ? `was due ${formatDate(a.dueDate)}` : `due ${formatDate(a.dueDate)}`) : "no date"})`,
    );
    return {
      owner,
      action_ids: mine.map((a) => a.id),
      subject: overdue ? `Riverside move: quick check-in (${mine.length} item${mine.length > 1 ? "s" : ""})` : "Riverside move: check-in on this week's items",
      body: [
        `Hi ${first(owner)},`,
        "",
        overdue
          ? "A quick check-in on your Riverside items. One is past its date, so I want to make sure nothing is stuck:"
          : "A quick check-in on your Riverside items for this week:",
        "",
        ...list,
        "",
        "Could you reply with the number and one of: done, on track, or stuck (and what you need)?",
        "",
        "Thanks,",
        settings.myName,
      ].join("\n"),
    };
  });
  const blocked = attention.find((a) => a.status === "blocked");
  const sponsor = settings.sponsor.split(",")[0].trim();
  const unblock_emails =
    blocked && sponsor
      ? [
          {
            action_id: blocked.id,
            recipient: sponsor,
            why_them: `As sponsor, ${first(sponsor)} can escalate with the contractor.`,
            subject: `Help needed: ${blocked.task.toLowerCase()}`,
            body: [
              `Hi ${first(sponsor)},`,
              "",
              `"${blocked.task}" is blocked${blocked.notes ? ` (${blocked.notes.replace(/\.$/, "").toLowerCase()})` : ""}. It's due ${formatDate(blocked.dueDate)} and feeds the move-day plan.`,
              "",
              "Could you call the contractor's director this week to get a committed date?",
              "",
              "Thanks,",
              settings.myName,
            ].join("\n"),
          },
        ]
      : [];
  return {
    overview: `${attention.length} of ${open.length} open actions need attention this week${at_risk.length ? `; ${at_risk.length} are at risk` : ""}. ${blocked ? `"${blocked.task}" is blocked and on the path to move weekend.` : "Nothing is blocked."}`,
    at_risk,
    owner_emails,
    unblock_emails,
  };
}

// ---------- Status report ----------

export function demoReport(
  input: { periodStart: string; periodEnd: string; audience: string; extraNotes: string },
  data: { actions: ActionItem[]; raidd: RaiddEntry[] },
  previousRag: string | undefined,
): ReportBody {
  const inPeriod = (iso: string | null | undefined) => !!iso && iso.slice(0, 10) >= input.periodStart && iso.slice(0, 10) <= input.periodEnd;
  const today = todayIso();
  const open = data.actions.filter((a) => a.status !== "done");
  const overdueHigh = open.filter((a) => a.priority === "high" && a.dueDate && a.dueDate < today);
  const done = data.actions.filter((a) => a.status === "done" && inPeriod(a.completedAt ?? a.updatedAt));
  const upcoming = open
    .filter((a) => a.dueDate && a.dueDate >= today && a.dueDate <= day(14))
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
  const openLog = data.raidd.filter((e) => e.status === "open" && e.type !== "decision");
  const highIssues = openLog.filter((e) => e.type === "issue" && e.severity === "high");
  const highRisks = openLog.filter((e) => e.severity === "high");
  const decisions = data.raidd.filter((e) => e.type === "decision" && inPeriod(e.createdAt));
  const rag = highIssues.some((e) => !e.response) ? "red" : overdueHigh.length || highRisks.length ? "amber" : "green";
  const word = { green: "Green", amber: "Amber", red: "Red" }[rag];
  const leadership = /lead|sponsor|steer|client/i.test(input.audience);
  return {
    overall: {
      rag,
      rationale:
        rag === "green"
          ? "Green: no high-priority actions overdue and no open high-impact issues."
          : `${word} rule: ${overdueHigh.length} high-priority action${overdueHigh.length === 1 ? " is" : "s are"} overdue and ${highRisks.length} high-impact item${highRisks.length === 1 ? " is" : "s are"} open in the RAIDD log.`,
    },
    dimensions: [
      {
        name: "Schedule",
        rag: overdueHigh.length ? "amber" : "green",
        rationale: overdueHigh.length ? `${overdueHigh.map((a) => a.task).join("; ")} overdue.` : "No high-priority actions overdue.",
      },
      { name: "Scope", rag: "green", rationale: "No change to the 180 staff moving." },
      { name: "Resources", rag: "green", rationale: "All open actions have owners." },
      {
        name: "Risks & issues",
        rag: highRisks.length ? "amber" : "green",
        rationale: highRisks.length ? `${highRisks.length} high-impact items open, each with a response.` : "No high-impact items open.",
      },
    ],
    headline:
      rag === "green"
        ? "On track for move weekend; no high-impact items open."
        : `Move weekend holds, with ${highRisks.length} high-impact item${highRisks.length === 1 ? "" : "s"} to watch, led by: ${highRisks[0].title.charAt(0).toLowerCase() + highRisks[0].title.slice(1)}.`,
    summary: [
      previousRag ? `Status is ${word}${previousRag === rag ? ", unchanged from" : ", was"} ${previousRag === rag ? "the last report" : `${previousRag[0].toUpperCase()}${previousRag.slice(1)} last report`}.` : `Status is ${word}.`,
      `${done.length} action${done.length === 1 ? "" : "s"} completed this period and ${upcoming.length} due in the next two weeks.`,
      input.extraNotes.trim() ? input.extraNotes.trim() : "",
    ]
      .filter(Boolean)
      .join(" "),
    accomplishments: done.slice(0, 6).map((a) => `${a.task} (${a.owner ?? "unassigned"})`),
    next_period: upcoming.slice(0, leadership ? 4 : 6).map((a) => `${a.task}, ${formatDate(a.dueDate)} (${a.owner ?? "unassigned"})`),
    risks_issues: highRisks.slice(0, 4).map((e) => `${e.title}: owner ${e.owner ?? "none"}; ${e.response || "no response yet"}`),
    decisions: decisions.map((e) => e.title),
    asks: highIssues.length ? [`Sponsor: help unblock "${highIssues[0].title}"`] : [],
    data_gaps: /budget|\d+%/i.test(input.extraNotes) ? [] : ["Is the program still within the approved budget? The records don't say."],
  };
}

// ---------- Calendar review ----------

export function demoCoach(
  stats: ReturnType<typeof weekStats>,
  events: ReviewEvent[],
  nextWeekByDay: { day: string; minutes: number }[],
): TimeReviewBody {
  const cats = stats.hours_by_category as Record<string, number>;
  const focus = cats["Focus time"] ?? 0;
  const program = cats["Program delivery"] ?? 0;
  const share = stats.booked_hours ? Math.round((program / stats.booked_hours) * 100) : 0;
  const facilities = events.find((e) => /facilities sync/i.test(e.subject));
  const cutover = events.find((e) => /cutover/i.test(e.subject));
  const allHands = events.find((e) => isMeeting(e) && e.attendees >= 100);
  const oneToOnes = events.filter((e) => /^1:1/i.test(e.subject)).map((e) => e.subject.replace(/^1:1\s*/i, ""));
  const busiest = [...nextWeekByDay].sort((a, b) => b.minutes - a.minutes)[0];
  return {
    headline: `${fmt(stats.booked_hours)} booked, ${share}% on program delivery, but only ${fmt(focus)} of focus time: protect two blocks next week.`,
    observations: [
      `Program delivery took ${fmt(program)} of ${fmt(stats.booked_hours)} booked (${share}%).`,
      `${stats.back_to_back_meetings} meetings started straight after another one, mostly after the 9:30 standup.`,
      `${stats.meetings_without_agenda} meeting invites had no agenda, including the recurring Facilities sync.`,
      `${stats.large_meetings_as_attendee} large meetings where you were only an attendee${allHands ? `, such as "${allHands.subject}"` : ""}.`,
      `Busiest day: ${stats.busiest_day.replace(/^(\d{4}-\d{2}-\d{2})/, (d) => formatDate(d))}.`,
    ],
    targets: [
      { target: "At least 8 hours of focus time a week", status: focus >= 8 ? "met" : "missed", note: `${fmt(focus)} booked as focus time.` },
      {
        target: "No more than 25 hours of meetings a week",
        status: stats.meeting_hours <= 25 ? "met" : "missed",
        note: `${fmt(stats.meeting_hours)} of meetings with other people.`,
      },
      {
        target: "A 1:1 with each direct report every week",
        status: "unclear",
        note: `1:1s with ${oneToOnes.join(" and ") || "no one"}; the team directory doesn't say who reports to you.`,
      },
    ],
    suggestions: [
      ...(facilities
        ? [{ ref: facilities.ref, meeting: facilities.subject, action: "make_async" as const, reason: "Recurring, 8 people, no agenda: a shared update note would cover most of it." }]
        : []),
      { ref: null, meeting: "Focus time", action: "protect" as const, reason: "Book two 2-hour blocks next week on your lightest mornings." },
      ...(cutover
        ? [{ ref: cutover.ref, meeting: cutover.subject, action: "add_agenda" as const, reason: "No agenda in the invite; send James three questions beforehand so the hour decides something." }]
        : []),
      ...(allHands
        ? [{ ref: allHands.ref, meeting: allHands.subject, action: "other" as const, reason: "Watch the recording at 1.5× instead if move week is busy." }]
        : []),
    ],
    look_ahead: [
      busiest ? `${formatDate(busiest.day)} already has ${fmt(Math.round((busiest.minutes / 60) * 10) / 10)} booked.` : "",
      "No focus time booked next week yet.",
      "The Facilities sync is still recurring with no agenda.",
    ].filter(Boolean),
  };
}

