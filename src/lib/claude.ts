import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { ActionItem, Meeting, Settings } from "./types";

// ---------- Schemas (structured outputs guarantee the JSON shape) ----------

const PriorityEnum = z.enum(["high", "medium", "low"]);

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
    }),
  ),
  risks: z.array(
    z.object({
      description: z.string(),
      type: z.enum(["risk", "issue", "dependency"]),
      severity: PriorityEnum,
      owner: z.string().nullable(),
      mitigation: z.string().nullable(),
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
  next_meeting: z.string().nullable(),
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
- Return empty arrays rather than padding with weak items.`;

export async function extractMeeting(
  settings: Settings,
  input: { notes: string; hintTitle?: string; hintDate?: string | null; hintAttendees?: string[] },
  openActions: ActionItem[],
  onProgress?: (chars: number) => void,
): Promise<Extraction> {
  const parts: string[] = [];
  parts.push(`Today's date: ${new Date().toISOString().slice(0, 10)}`);
  const ctx = programContext(settings);
  if (ctx) parts.push(ctx);
  if (input.hintTitle) parts.push(`Meeting title (from calendar): ${input.hintTitle}`);
  if (input.hintDate) parts.push(`Meeting date (from calendar): ${input.hintDate}`);
  if (input.hintAttendees?.length) parts.push(`Invited attendees: ${input.hintAttendees.join(", ")}`);
  const team = settings.team.split("\n").map((s) => s.trim()).filter(Boolean);
  if (team.length) parts.push(`Known team members:\n${team.map((t) => `- ${t}`).join("\n")}`);
  if (openActions.length) {
    const list = openActions
      .slice(0, 200)
      .map((a) => `- id=${a.id} | ${a.task} | owner: ${a.owner ?? "unassigned"} | status: ${a.status}`)
      .join("\n");
    parts.push(`Existing open action items (for updates_to_existing):\n${list}`);
  }
  parts.push(`<notes>\n${input.notes}\n</notes>`);
  return runStructured(settings, ExtractionSchema, EXTRACT_SYSTEM, parts.join("\n\n"), onProgress);
}

export async function draftFollowUp(
  settings: Settings,
  meeting: Meeting,
  actions: ActionItem[],
  tone: string,
): Promise<FollowUp> {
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
