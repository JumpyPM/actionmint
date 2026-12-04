import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { demoDelay, isDemo } from "./mode";
import { demoCheckIns, demoCoach, demoExtraction, demoFollowUp, demoReport } from "../demo/responses";
import { demoCategory } from "../demo/calendar";
import { byDay } from "./time";
import { ActionItem, DEFAULT_RAG_RULES, DEFAULT_TIME_CATEGORIES, ReviewEvent, HEALTH_LABEL, Meeting, RaiddEntry, ReportBody, Settings, StatusReport } from "./types";

// ---------- Schemas (structured outputs guarantee the JSON shape) ----------

const PriorityEnum = z.enum(["high", "medium", "low"]);
const FromCue = z
  .boolean()
  .describe('true only if someone explicitly dictated this entry in the meeting, e.g. "add a risk…", "action for Peter…", "log a decision…"');

export const ExtractionSchema = z.object({
  title: z.string().describe("Short, specific meeting title"),
  meeting_date: z.string().nullable().describe("YYYY-MM-DD if known, else null"),
  attendees: z.array(z.string()),
  summary: z.string().describe("3-6 sentence executive summary: purpose, outcomes, what happens next"),
  decisions: z.array(
    z.object({
      text: z.string(),
      owner: z.string().nullable(),
      context: z.string().describe("One sentence on why / what it affects"),
      source_quote: z.string().describe("Short verbatim excerpt from the notes"),
      from_cue: FromCue,
    }),
  ),
  action_items: z.array(
    z.object({
      task: z.string().describe("Starts with a verb; specific enough to act on without the notes"),
      owner: z.string().nullable(),
      due_date: z.string().nullable().describe("YYYY-MM-DD; resolve relative dates against the meeting date"),
      priority: PriorityEnum,
      source_quote: z.string().describe("Short verbatim excerpt from the notes that supports this item"),
      confidence: PriorityEnum.describe("How clearly the notes state this as a commitment"),
      from_cue: FromCue,
    }),
  ),
  risks: z.array(
    z.object({
      description: z.string().describe("Stands on its own without the notes"),
      type: z.enum(["risk", "assumption", "issue", "dependency"]),
      severity: PriorityEnum.describe("Impact on the program"),
      owner: z.string().nullable(),
      due_date: z.string().nullable().describe("YYYY-MM-DD review or resolve-by date if stated"),
      mitigation: z.string().nullable().describe("Mitigation, validation plan or resolution, if discussed"),
      source_quote: z.string().describe("Short verbatim excerpt from the notes"),
      from_cue: FromCue,
    }),
  ),
  open_questions: z.array(z.object({ question: z.string(), owner: z.string().nullable() })),
  updates_to_existing: z
    .array(
      z.object({
        id: z.string().describe("id of an existing open action item"),
        new_status: z.enum(["done", "in_progress", "blocked"]),
        evidence: z.string().describe("Short verbatim excerpt showing the status change"),
      }),
    )
    .describe("Only for existing open actions the notes clearly report progress on"),
  raidd_updates: z
    .array(
      z.object({
        id: z.string().describe("id of an existing RAIDD log entry"),
        new_status: z.enum(["open", "closed"]).nullable().describe("closed = resolved, retired, validated or superseded"),
        new_severity: PriorityEnum.nullable(),
        new_owner: z.string().nullable(),
        new_due_date: z.string().nullable(),
        note: z.string().describe("One sentence: what changed"),
        evidence: z.string().describe("Short verbatim excerpt from the notes"),
        from_cue: FromCue,
      }),
    )
    .describe("Changes to entries already in the RAIDD log. Use null for fields that did not change."),
  next_meeting: z.string().nullable(),
  clarifying_questions: z
    .array(
      z.object({
        question: z.string().describe("Short, specific question for the program manager"),
        target_type: z.enum(["action", "risk", "decision", "none"]).describe("Which list the question is about"),
        target_index: z.number().int().nullable().describe("0-based index into action_items, risks or decisions; null for none"),
        field: z
          .enum(["owner", "due_date", "keep", "type", "other"])
          .describe('What the answer sets. keep = whether the item is real (values "keep" / "drop"); type = risk, assumption, issue or dependency'),
        options: z
          .array(z.object({ label: z.string(), value: z.string() }))
          .describe("2-4 likely answers. Values: a name for owner, YYYY-MM-DD for due_date, keep/drop, a type, or a short text"),
      }),
    )
    .describe("At most 4 questions, only where the answer would materially change the record; often empty"),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

const FollowUpSchema = z.object({
  subject: z.string(),
  body: z.string().describe("Plain-text email body"),
});
export type FollowUp = z.infer<typeof FollowUpSchema>;

// ---------- Client ----------

export class ClaudeError extends Error {}

function client(settings: Settings): Anthropic {
  if (!settings.apiKey) throw new ClaudeError("Add your Anthropic API key in Settings first.");
  // The key is supplied by the person using the app and only ever sent to api.anthropic.com.
  return new Anthropic({ apiKey: settings.apiKey, dangerouslyAllowBrowser: true });
}

function describeError(err: unknown): string {
  if (err instanceof ClaudeError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) return "The API key was rejected. Check it in Settings.";
  if (err instanceof Anthropic.PermissionDeniedError) return "This API key is not allowed to use that model.";
  if (err instanceof Anthropic.NotFoundError) return "Model not found. Check the model name in Settings.";
  if (err instanceof Anthropic.RateLimitError) return "Rate limited by the API. Wait a moment and try again.";
  if (err instanceof Anthropic.BadRequestError) return `The API rejected the request: ${err.message}`;
  if (err instanceof Anthropic.APIError) return `API error ${err.status ?? ""}: ${err.message}`;
  if (err instanceof Error) return err.message;
  return String(err);
}

async function runStructured<T extends z.ZodType>(
  settings: Settings,
  schema: T,
  system: string,
  user: string,
  onProgress?: (chars: number) => void,
): Promise<z.infer<T>> {
  try {
    const stream = client(settings).beta.messages.stream({
      model: settings.model,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default", // if the model declines, the API retries on its default fallback model
      output_config: { effort: settings.effort, format: betaZodOutputFormat(schema) },
      system,
      messages: [{ role: "user", content: user }],
    });
    let chars = 0;
    stream.on("text", (delta) => {
      chars += delta.length;
      onProgress?.(chars);
    });
    const msg = await stream.finalMessage();
    if (msg.stop_reason === "refusal") throw new ClaudeError("Claude declined to process these notes.");
    if (msg.stop_reason === "max_tokens")
      throw new ClaudeError("The response was cut off. Try splitting very long notes into parts.");
    const parsed = (msg as { parsed_output?: unknown }).parsed_output;
    if (parsed == null) throw new ClaudeError("Claude's response could not be parsed. Please try again.");
    return parsed as z.infer<T>;
  } catch (err) {
    throw new ClaudeError(describeError(err));
  }
}

/** In the demo: wait a moment, reporting progress as if Claude were writing. */
async function simulate(onProgress?: (chars: number) => void, ms = 1800) {
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await demoDelay(ms / steps);
    onProgress?.(i * 410);
  }
}

// ---------- Program context ----------

/** A short description of the person's program, so Claude understands names, jargon and what matters. */
function programContext(settings: Settings): string {
  const lines = [
    settings.companyName && `Company: ${settings.companyName}`,
    settings.teamName && `Team: ${settings.teamName}`,
    settings.programName && `Program/project: ${settings.programName}`,
    settings.programGoal && `Program goal: ${settings.programGoal}`,
    settings.sponsor && `Sponsor: ${settings.sponsor}`,
    settings.myName && `Program manager (the user): ${settings.myName}${settings.myRole ? `, ${settings.myRole}` : ""}`,
    settings.targetDate && `Target date: ${settings.targetDate}`,
    settings.nextMilestone &&
      `Next milestone: ${settings.nextMilestone}${settings.nextMilestoneDate ? ` (${settings.nextMilestoneDate})` : ""}`,
  ].filter(Boolean);
  return lines.length ? `Program context:\n${lines.join("\n")}` : "";
}

// ---------- Tasks ----------

const EXTRACT_SYSTEM = `You are a meticulous program and operations manager's assistant.
You turn raw meeting notes, transcripts, calendar invites or email threads into a reliable record: decisions, action items, risks/issues/dependencies and open questions.

Rules:
- Only record what the source supports. Never invent owners, dates or commitments. Use null when unknown.
- An action item is a commitment or clearly assigned task, not a topic that was merely discussed. Mark weaker, implied ones with confidence "low".
- Write tasks so they make sense on their own, starting with a verb ("Send revised budget to Finance").
- Owners: use the person's name as it appears. If a known team list is given, map nicknames and first names to the full name from that list.
- Dates: resolve relative dates ("Friday", "end of next week", "EOM") to YYYY-MM-DD using the meeting date (or today's date if the meeting date is unknown).
- Priority: high = blocks others, has a near deadline, or was flagged urgent; low = nice-to-have.
- source_quote and evidence must be short verbatim excerpts copied from the notes.
- For updates_to_existing, only reference ids from the provided list of open actions, and only when the notes clearly report progress.

RAIDD log (Risks, Assumptions, Issues, Dependencies, Decisions):
- risk = something that might happen and would hurt the program; issue = a problem happening now; assumption = something the plan relies on being true but not yet confirmed; dependency = something the program needs from another team, vendor or project; decision = a choice that was made (not merely discussed).
- If an entry already in the RAIDD log is discussed again, do not create a duplicate: record the change in raidd_updates (e.g. a risk that has materialised is closed, with a new issue raised; a dependency delivered is closed; an assumption confirmed is closed).

Spoken cues:
- People may dictate entries during the meeting, e.g. "add a risk to the RAID: vendor may slip, owner Peter, review by 12 June", "action for Maria: send the budget by Friday", "log a decision: we go with option B", "record an assumption…", "close the risk about the data migration".
- Treat these as authoritative instructions: create (or update) exactly that entry, using the stated type, owner, date and wording (tidied into a clear sentence), set from_cue true, and confidence "high" for actions.
- Do not also create a second entry for the discussion around the same cue. The cue phrase itself is not a topic.
- Set from_cue false for everything you inferred from discussion.

Clarifying questions:
- Ask the program manager at most 4 questions, only where the notes are genuinely unclear and the answer would change the record: a high-priority action with no clear owner; a vague date ("end of the month" across a month boundary, "next sprint", "after the audit"); a name that could be two people; a statement that may or may not be a commitment; a risk that may already be an issue.
- Do not ask what you can resolve from the notes, the team list or the meeting date. Do not ask about low-stakes items.
- Still fill in your best reading of the record (or null), and point the question at the item it would change with target_type and target_index.
- Give 2-4 likely answers as options, most likely first.
- If clarifications from the program manager are provided, apply them as authoritative facts, do not ask those questions again, and ask new questions only if something critical is still unclear.

- Return empty arrays rather than padding with weak items.`;

export async function extractMeeting(
  settings: Settings,
  input: {
    notes: string;
    hintTitle?: string;
    hintDate?: string | null;
    hintAttendees?: string[];
    clarifications?: { question: string; answer: string }[];
  },
  openActions: ActionItem[],
  raidd: RaiddEntry[],
  onProgress?: (chars: number) => void,
): Promise<Extraction> {
  if (isDemo()) {
    await simulate(onProgress);
    return demoExtraction(openActions, raidd, input.clarifications);
  }
  const parts: string[] = [];
  parts.push(`Today's date: ${new Date().toISOString().slice(0, 10)}`);
  const ctx = programContext(settings);
  if (ctx) parts.push(ctx);
  if (input.hintTitle) parts.push(`Meeting title (from calendar): ${input.hintTitle}`);
  if (input.hintDate) parts.push(`Meeting date (from calendar): ${input.hintDate}`);
  if (input.hintAttendees?.length) parts.push(`Invited attendees: ${input.hintAttendees.join(", ")}`);
  const team = settings.teamMembers.filter((m) => m.name.trim());
  if (team.length)
    parts.push(`Known team members:\n${team.map((t) => `- ${t.name}${t.role ? ` (${t.role})` : ""}`).join("\n")}`);
  if (openActions.length) {
    const list = openActions
      .slice(0, 200)
      .map((a) => `- id=${a.id} | ${a.task} | owner: ${a.owner ?? "unassigned"} | status: ${a.status}`)
      .join("\n");
    parts.push(`Existing open action items (for updates_to_existing):\n${list}`);
  }
  const log = raidd.filter((e) => e.status === "open").slice(0, 200);
  if (log.length) {
    const list = log
      .map((e) => `- id=${e.id} | ${e.type} | ${e.title} | owner: ${e.owner ?? "none"} | impact: ${e.severity}${e.dueDate ? ` | due: ${e.dueDate}` : ""}`)
      .join("\n");
    parts.push(`Existing open RAIDD log entries (for raidd_updates; do not duplicate these):\n${list}`);
  }
  parts.push(`<notes>\n${input.notes}\n</notes>`);
  if (input.clarifications?.length)
    parts.push(
      `Clarifications from the program manager (authoritative; apply them):\n${input.clarifications.map((c) => `Q: ${c.question}\nA: ${c.answer}`).join("\n\n")}`,
    );
  return runStructured(settings, ExtractionSchema, EXTRACT_SYSTEM, parts.join("\n\n"), onProgress);
}

export async function draftFollowUp(
  settings: Settings,
  meeting: Meeting,
  actions: ActionItem[],
  tone: string,
): Promise<FollowUp> {
  if (isDemo()) {
    await simulate(undefined, 1000);
    return demoFollowUp(settings, meeting, actions);
  }
  const system = `You write concise, professional meeting follow-up emails for a program/operations manager.
Structure: one-line thanks/context, short summary, decisions, action items as a list in the form "Owner — task (due date)", open questions, next meeting if known.
Use plain text (no markdown symbols other than "-" bullets). Do not invent anything not in the record. Sign off with the sender's name if given.`;
  const record = {
    title: meeting.title,
    date: meeting.date,
    attendees: meeting.attendees,
    summary: meeting.summary,
    decisions: meeting.decisions,
    action_items: actions.map((a) => ({ task: a.task, owner: a.owner, due: a.dueDate, status: a.status })),
    risks: meeting.risks,
    open_questions: meeting.openQuestions,
    next_meeting: meeting.nextMeeting,
  };
  const sender = [settings.myName, settings.myRole, settings.teamName, settings.companyName].filter(Boolean).join(", ");
  const ctx = programContext(settings);
  const user = `Tone: ${tone}\nSender (sign off with name, and role/team on the next line if given): ${sender || "(not given)"}${ctx ? `\n\n${ctx}` : ""}\n\nMeeting record (JSON):\n${JSON.stringify(record, null, 2)}`;
  return runStructured(settings, FollowUpSchema, system, user);
}

// ---------- Follow-through check-ins ----------

const CheckInSchema = z.object({
  overview: z.string().describe("2-4 sentences for the program manager: where follow-through stands and what needs attention first"),
  at_risk: z.array(
    z.object({
      action_id: z.string(),
      level: z.enum(["high", "medium"]),
      reason: z.string().describe("One short sentence on why this is likely to slip or is already a problem"),
    }),
  ),
  owner_emails: z.array(
    z.object({
      owner: z.string().describe("The owner's name exactly as written in the action list"),
      action_ids: z.array(z.string()).describe("Ids of the actions this email covers"),
      subject: z.string(),
      body: z.string().describe("Plain-text email body"),
    }),
  ),
  unblock_emails: z.array(
    z.object({
      action_id: z.string(),
      recipient: z.string().describe("Name of the person best placed to remove the blocker, from the team list or the sponsor"),
      why_them: z.string().describe("One short sentence on why this person can help"),
      subject: z.string(),
      body: z.string(),
    }),
  ),
});
export type CheckIns = z.infer<typeof CheckInSchema>;

const CHECKIN_SYSTEM = `You help a program manager follow through on action items agreed in meetings.

You get the open action items, with meeting context, the team directory and today's date. Do three things:

1. at_risk: flag actions that are overdue, blocked, or likely to slip. Signals: due soon with status still "open"; vague tasks; no owner; an owner carrying many urgent items; links to open risks, issues or dependencies in the RAIDD log; notes showing repeated delays. Give a concrete reason. Do not flag everything: only what deserves attention.

2. owner_emails: one short check-in email per owner whose actions need attention (overdue, due within 7 days, blocked, or flagged at risk). Skip owners with nothing that needs attention, and skip "Unassigned".
   - Address them by first name. Be warm, specific and brief; firmer if something is overdue.
   - List each relevant task on its own numbered line with its due date, and one phrase of context on why it matters (what it unblocks, the milestone it feeds) when the record supports it.
   - Ask them to reply with the task number and one of: done, on track, or stuck (with what they need).
   - Sign off as the program manager.
   - If you need to say a date, use a form like "Fri 12 Dec".

3. unblock_emails: for blocked actions, and only when the notes or meeting context make clear who could remove the blocker (a team member, or the sponsor for decisions, budget or escalation), draft a short, polite email to that person explaining what is blocked, the impact, and the specific help needed. Do not email the owner here; they get the check-in.

Rules: use only facts in the provided records; never invent commitments, dates or blockers. Plain text, "-" or numbered lines only, no markdown. Use action ids exactly as given.`;

export async function prepareCheckIns(
  settings: Settings,
  actions: ActionItem[],
  meetings: Meeting[],
  raidd: RaiddEntry[],
  onProgress?: (chars: number) => void,
): Promise<CheckIns> {
  if (isDemo()) {
    await simulate(onProgress);
    return demoCheckIns(settings, actions);
  }
  const open = actions.filter((a) => a.status !== "done");
  if (!open.length) throw new ClaudeError("There are no open actions to check in on.");
  const meetingById = new Map(meetings.map((m) => [m.id, m]));
  const records = open.slice(0, 300).map((a) => {
    const m = meetingById.get(a.meetingId);
    return {
      id: a.id,
      task: a.task,
      owner: a.owner ?? "Unassigned",
      due: a.dueDate,
      status: a.status,
      priority: a.priority,
      notes: a.notes || undefined,
      quote_from_meeting: a.sourceQuote || undefined,
      meeting: m ? `${m.title}${m.date ? ` (${m.date})` : ""}` : undefined,
      last_nudged: a.lastNudgedAt?.slice(0, 10),
    };
  });
  const relevantMeetings = [...new Set(open.map((a) => a.meetingId))]
    .map((id) => meetingById.get(id))
    .filter((m): m is Meeting => !!m)
    .map((m) => ({ title: m.title, date: m.date, open_questions: m.openQuestions }));
  const openLog = raidd
    .filter((e) => e.status === "open" && e.type !== "decision")
    .slice(0, 150)
    .map((e) => ({ type: e.type, title: e.title, owner: e.owner, impact: e.severity, due: e.dueDate, response: e.response || undefined }));
  const directory = settings.teamMembers
    .filter((m) => m.name.trim())
    .map((m) => `- ${m.name}${m.role ? ` (${m.role})` : ""}`);

  const parts = [`Today's date: ${new Date().toISOString().slice(0, 10)}`];
  const ctx = programContext(settings);
  if (ctx) parts.push(ctx);
  parts.push(`Program manager signing the emails: ${[settings.myName, settings.myRole].filter(Boolean).join(", ") || "(name not given)"}`);
  if (directory.length) parts.push(`Team directory:\n${directory.join("\n")}`);
  parts.push(`Open action items (JSON):\n${JSON.stringify(records, null, 2)}`);
  parts.push(`Open RAIDD log entries: risks, assumptions, issues, dependencies (JSON):\n${JSON.stringify(openLog, null, 2)}`);
  parts.push(`Open questions from the related meetings (JSON):\n${JSON.stringify(relevantMeetings, null, 2)}`);
  return runStructured(settings, CheckInSchema, CHECKIN_SYSTEM, parts.join("\n\n"), onProgress);
}

// ---------- Weekly status report ----------

const RagEnum = z.enum(["green", "amber", "red"]);
const ReportSchema = z.object({
  overall: z.object({
    rag: RagEnum,
    rationale: z.string().describe("1-2 sentences naming the specific rule(s) and facts that set this status"),
  }),
  dimensions: z
    .array(z.object({ name: z.string(), rag: RagEnum, rationale: z.string().describe("One sentence, with the facts behind it") }))
    .describe("One entry per dimension named in the rules, in that order"),
  headline: z.string().describe("One sentence a busy executive could read alone"),
  summary: z.string().describe("3-5 sentences: progress, what changed since the last report, what needs attention"),
  accomplishments: z.array(z.string()).describe("Completed work and outcomes this period, most important first"),
  next_period: z.array(z.string()).describe("Planned work for the next period, with owner and date where known"),
  risks_issues: z.array(z.string()).describe("Top risks, issues and dependencies to watch, each with owner and response"),
  decisions: z.array(z.string()).describe("Decisions made this period"),
  asks: z.array(z.string()).describe("Specific help or decisions needed from the audience; empty if none"),
  data_gaps: z
    .array(z.string())
    .describe("Things the rules ask about that the records cannot answer (e.g. budget), phrased as questions for the program manager"),
});

const REPORT_SYSTEM = `You write the weekly status report for a program manager, from their own records: meetings, action items and the RAIDD log.

How to rate status:
- Apply the program manager's RAG rules exactly as written. Rate each dimension the rules name, then the overall status.
- In each rationale, cite the rule and the concrete facts (counts, item names, dates) that triggered it. If a rule cannot be assessed from the records, say so in data_gaps instead of guessing, and rate on what you can assess.
- Compare with the previous report if one is given, and mention the trend (improved, unchanged, worsened) in the summary.

How to write:
- Write for the stated audience. Leadership and sponsors want outcomes, risks and asks, not task lists; a team audience wants more detail.
- Be specific and brief. Each list item is one line: what, who, when. Most important first. At most 6 items per list.
- Use only facts in the records and the program manager's extra notes. Never invent progress, dates or numbers.
- Plain text inside each string; no markdown.`;

export interface ReportInput {
  periodStart: string;
  periodEnd: string;
  audience: string;
  extraNotes: string;
}

export async function prepareReport(
  settings: Settings,
  input: ReportInput,
  data: { meetings: Meeting[]; actions: ActionItem[]; raidd: RaiddEntry[]; previous: StatusReport | undefined },
  onProgress?: (chars: number) => void,
): Promise<ReportBody> {
  if (isDemo()) {
    await simulate(onProgress, 2200);
    return demoReport(input, data, data.previous?.body.overall.rag);
  }
  const { periodStart: from, periodEnd: to } = input;
  const inPeriod = (iso: string | null | undefined) => !!iso && iso.slice(0, 10) >= from && iso.slice(0, 10) <= to;
  const todayIso = new Date().toISOString().slice(0, 10);
  const meetingTitle = new Map(data.meetings.map((m) => [m.id, m.title]));
  const act = (a: ActionItem) => ({
    task: a.task,
    owner: a.owner ?? "Unassigned",
    due: a.dueDate,
    status: a.status,
    priority: a.priority,
    notes: a.notes || undefined,
    meeting: meetingTitle.get(a.meetingId),
  });
  const open = data.actions.filter((a) => a.status !== "done");
  const records = {
    meetings_this_period: data.meetings
      .filter((m) => inPeriod(m.date ?? m.createdAt))
      .slice(0, 30)
      .map((m) => ({ title: m.title, date: m.date, summary: m.summary, open_questions: m.openQuestions.map((q) => q.question) })),
    actions_completed_this_period: data.actions.filter((a) => a.status === "done" && inPeriod(a.completedAt ?? a.updatedAt)).slice(0, 80).map(act),
    actions_added_this_period: data.actions.filter((a) => inPeriod(a.createdAt)).slice(0, 80).map(act),
    open_actions_counts: {
      open: open.length,
      overdue: open.filter((a) => a.dueDate && a.dueDate < todayIso).length,
      blocked: open.filter((a) => a.status === "blocked").length,
      high_priority_overdue: open.filter((a) => a.priority === "high" && a.dueDate && a.dueDate < todayIso).length,
    },
    open_actions_overdue_blocked_or_due_in_14_days: open
      .filter((a) => a.status === "blocked" || (a.dueDate && a.dueDate <= addDays(todayIso, 14)))
      .slice(0, 80)
      .map(act),
    raidd_open: data.raidd
      .filter((e) => e.status === "open" && e.type !== "decision")
      .slice(0, 80)
      .map((e) => ({ type: e.type, title: e.title, owner: e.owner, impact: e.severity, due: e.dueDate, response: e.response || undefined })),
    raidd_changed_this_period: data.raidd
      .filter((e) => e.history.some((h) => inPeriod(h.date)) || (e.status === "closed" && inPeriod(e.updatedAt)))
      .slice(0, 40)
      .map((e) => ({ type: e.type, title: e.title, status: e.status, changes: e.history.filter((h) => inPeriod(h.date)).map((h) => h.note) })),
    decisions_this_period: data.raidd
      .filter((e) => e.type === "decision" && inPeriod(e.createdAt))
      .map((e) => ({ decision: e.title, owner: e.owner, rationale: e.response || undefined })),
  };

  const parts = [`Today's date: ${todayIso}`, `Report period: ${from} to ${to}`, `Audience: ${input.audience}`];
  const ctx = programContext(settings);
  if (ctx) parts.push(ctx);
  if (settings.health)
    parts.push(
      `Status the program manager last set${settings.healthUpdatedAt ? ` (on ${settings.healthUpdatedAt})` : ""}: ${HEALTH_LABEL[settings.health]}${settings.healthNote ? `. Reason: ${settings.healthNote}` : ""}`,
    );
  parts.push(`RAG rules (from the program manager):\n${settings.ragRules.trim() || DEFAULT_RAG_RULES}`);
  if (data.previous)
    parts.push(
      `Previous report (${data.previous.periodStart} to ${data.previous.periodEnd}): overall ${data.previous.body.overall.rag}. ${data.previous.body.headline}\nDimensions: ${data.previous.body.dimensions.map((d) => `${d.name}: ${d.rag}`).join(", ")}`,
    );
  if (input.extraNotes.trim()) parts.push(`Extra notes from the program manager (treat as facts):\n${input.extraNotes.trim()}`);
  parts.push(`Records (JSON):\n${JSON.stringify(records, null, 2)}`);
  return runStructured(settings, ReportSchema, REPORT_SYSTEM, parts.join("\n\n"), onProgress);
}

function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// ---------- Calendar time review ----------
// Two steps: Claude sorts events into the person's categories, the app adds up the hours,
// then Claude coaches using exact totals (so the numbers it quotes are right).

const CategorizeSchema = z.object({
  assignments: z.array(z.object({ ref: z.number().int(), category: z.string() })).describe("One per event, using a category name exactly as given"),
});

const CATEGORIZE_SYSTEM = `You sort a program manager's calendar events into their own categories.
Assign every event to exactly one category, using the names exactly as given. Use the subject, organizer, attendee count, Outlook category and the program context. Blocks the program manager organised with no other attendees are usually focus time if such a category exists. If nothing fits, use "Other".`;

const CoachSchema = z.object({
  headline: z.string().describe("One sentence: where the week's time went and the single most useful change"),
  observations: z.array(z.string()).describe("3-6 specific patterns, with numbers (hours, counts, days)"),
  targets: z.array(
    z.object({ target: z.string(), status: z.enum(["met", "missed", "unclear"]), note: z.string().describe("The numbers behind it") }),
  ),
  suggestions: z
    .array(
      z.object({
        ref: z.number().int().nullable().describe("ref of the event (this week or next week), or null for a general suggestion"),
        meeting: z.string().describe("Meeting subject, or a short label for a general suggestion"),
        action: z.enum(["decline", "shorten", "delegate", "make_async", "reduce_frequency", "add_agenda", "protect", "reschedule", "other"]),
        reason: z.string().describe("One sentence, specific to this meeting"),
      }),
    )
    .describe("At most 6, most valuable first. Prefer recurring meetings and next week's calendar, where a change still helps"),
  look_ahead: z.array(z.string()).describe("2-4 watch-outs for next week: overloaded days, back-to-backs, missing focus time, invites with no agenda"),
});

const COACH_SYSTEM = `You coach a program manager on where their time goes, from their calendar.

- Check each target they set against the hour totals provided (use these numbers exactly; do not re-add them).
- Note patterns that matter: share of time on the program vs everything else, meeting-heavy days, back-to-backs, large meetings where they are only an attendee, recurring meetings that may have outlived their purpose, invites with no agenda, missing 1:1s, little time with the sponsor. Compare with the previous review if given.
- Suggest a few concrete changes, mostly to recurring meetings and next week's calendar. Be practical and kind: a program manager can't decline their own steering committee.
- Use only the data given. Do not guess what a meeting was about beyond its subject. Plain text, no markdown.`;

export interface TimeInput {
  thisWeek: ReviewEvent[];
  nextWeek: ReviewEvent[];
  previous?: { periodEnd: string; bookedHours: number; byCategory: { category: string; hours: number }[] };
}

const compactEvent = (e: ReviewEvent) => ({
  ref: e.ref,
  subject: e.subject,
  start: new Date(e.start).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  minutes: e.minutes,
  attendees: e.attendees,
  organizer: e.isOrganizer ? "me" : e.organizer,
  recurring: e.recurring || undefined,
  has_agenda: e.hasAgenda,
  tentative: e.tentative || undefined,
  outlook_category: e.category || undefined,
});

export async function categorizeEvents(settings: Settings, categories: string[], events: ReviewEvent[]): Promise<Map<number, string>> {
  if (isDemo()) {
    await simulate(undefined, 900);
    return new Map(events.map((e) => [e.ref, demoCategory(e.subject, e.attendees)]));
  }
  const names = [...categories, "Other"];
  const parts = [
    programContext(settings),
    `The program manager's categories:\n${settings.timeCategories.trim() || DEFAULT_TIME_CATEGORIES}`,
    `Category names to use exactly: ${names.join(" | ")}`,
    `Events (JSON):\n${JSON.stringify(events.map(compactEvent))}`,
  ].filter(Boolean);
  const r = await runStructured({ ...settings, effort: "low" }, CategorizeSchema, CATEGORIZE_SYSTEM, parts.join("\n\n"));
  const lower = new Map(names.map((n) => [n.toLowerCase(), n]));
  return new Map(r.assignments.map((a) => [a.ref, lower.get(a.category.trim().toLowerCase()) ?? "Other"]));
}

export async function coachCalendar(
  settings: Settings,
  input: TimeInput & { stats: Record<string, unknown> },
  onProgress?: (chars: number) => void,
): Promise<z.infer<typeof CoachSchema>> {
  if (isDemo()) {
    await simulate(onProgress, 1500);
    const days = [...new Set(input.nextWeek.map((e) => new Date(e.start).toLocaleDateString("sv")))].sort();
    return demoCoach(input.stats as never, input.thisWeek, byDay(input.nextWeek, days));
  }
  const parts = [`Today's date: ${new Date().toISOString().slice(0, 10)}`];
  const ctx = programContext(settings);
  if (ctx) parts.push(ctx);
  parts.push(`The program manager's categories and targets:\n${settings.timeCategories.trim() || DEFAULT_TIME_CATEGORIES}`);
  parts.push(`Totals for the review week (calculated; use exactly):\n${JSON.stringify(input.stats, null, 2)}`);
  if (input.previous)
    parts.push(
      `Previous review (week ending ${input.previous.periodEnd}): ${input.previous.bookedHours} hours booked; by category: ${input.previous.byCategory.map((c) => `${c.category} ${c.hours}h`).join(", ")}`,
    );
  parts.push(`Review week events, with the category each was given (JSON):\n${JSON.stringify(input.thisWeek.map(compactEvent))}`);
  parts.push(`Next week's events (JSON):\n${JSON.stringify(input.nextWeek.map(compactEvent))}`);
  return runStructured(settings, CoachSchema, COACH_SYSTEM, parts.join("\n\n"), onProgress);
}
