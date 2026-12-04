import { useState } from "react";
import { Extraction } from "../lib/claude";
import { dueLabel, formatDate } from "../lib/dates";
import { uid } from "../lib/storage";
import { ActionItem, Meeting, Priority, RAIDD_LABEL, RaiddEntry, RaiddStatus, RaiddType } from "../lib/types";

export interface RaiddUpdate {
  id: string;
  status: RaiddStatus | null;
  severity: Priority | null;
  owner: string | null;
  dueDate: string | null;
  note: string;
}

export interface SaveBundle {
  meeting: Meeting;
  actions: ActionItem[];
  updates: { id: string; status: ActionItem["status"]; note: string }[];
  raidd: RaiddEntry[];
  raiddUpdates: RaiddUpdate[];
}

interface Props {
  extraction: Extraction;
  notes: string;
  source: Meeting["source"];
  openActions: ActionItem[];
  raidd: RaiddEntry[];
  priorClarifications: Clarification[];
  refining: boolean;
  onRefine: (c: Clarification[]) => void;
  onCancel: () => void;
  onSave: (b: SaveBundle) => void;
}

export interface Clarification {
  question: string;
  answer: string;
}
type Question = Extraction["clarifying_questions"][number];
type Answer = { answer: string; local: boolean } | "skipped";
const LOG_TYPES = ["risk", "assumption", "issue", "dependency"];

type DraftAction = Extraction["action_items"][number] & { keep: boolean };
interface DraftLog {
  type: RaiddType;
  title: string;
  owner: string | null;
  dueDate: string | null;
  severity: Priority;
  response: string;
  sourceQuote: string;
  fromCue: boolean;
  keep: boolean;
}
const STATUS_WORD = { done: "Done", in_progress: "In progress", blocked: "Blocked" } as const;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ReviewPanel({
  extraction,
  notes,
  source,
  openActions,
  raidd,
  priorClarifications,
  refining,
  onRefine,
  onCancel,
  onSave,
}: Props) {
  const [title, setTitle] = useState(extraction.title);
  const [date, setDate] = useState(extraction.meeting_date ?? "");
  const [summary, setSummary] = useState(extraction.summary);
  const [items, setItems] = useState<DraftAction[]>(
    extraction.action_items.map((a) => ({ ...a, keep: a.confidence !== "low" })),
  );
  const [editing, setEditing] = useState<number | null>(null);
  const validUpdates = extraction.updates_to_existing.filter((u) => openActions.some((a) => a.id === u.id));
  const [applyUpdates, setApplyUpdates] = useState<Record<string, boolean>>(
    Object.fromEntries(validUpdates.map((u) => [u.id, true])),
  );

  const [log, setLog] = useState<DraftLog[]>(() => [
    ...extraction.risks.map((r) => ({
      type: r.type,
      title: r.description,
      owner: r.owner,
      dueDate: r.due_date,
      severity: r.severity,
      response: r.mitigation ?? "",
      sourceQuote: r.source_quote,
      fromCue: r.from_cue,
      keep: true,
    })),
    ...extraction.decisions.map((d) => ({
      type: "decision" as const,
      title: d.text,
      owner: d.owner,
      dueDate: null,
      severity: "medium" as const,
      response: d.context,
      sourceQuote: d.source_quote,
      fromCue: d.from_cue,
      keep: true,
    })),
  ]);
  const logById = new Map(raidd.map((e) => [e.id, e]));
  const validLogUpdates = extraction.raidd_updates.filter((u) => logById.has(u.id));
  const [applyLog, setApplyLog] = useState<Record<string, boolean>>(
    Object.fromEntries(validLogUpdates.map((u) => [u.id, true])),
  );

  const questions = extraction.clarifying_questions ?? [];
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const clarifications: Clarification[] = [
    ...priorClarifications,
    ...questions.flatMap((q, i) => {
      const a = answers[i];
      return a && a !== "skipped" ? [{ question: q.question, answer: a.answer }] : [];
    }),
  ];
  const needsRefine = Object.values(answers).some((a) => a !== "skipped" && !a.local);

  /** Index into the combined RAIDD draft list (risks first, then decisions), or -1. */
  const logIndex = (q: Question) =>
    q.target_index == null
      ? -1
      : q.target_type === "risk" && q.target_index < extraction.risks.length
        ? q.target_index
        : q.target_type === "decision" && q.target_index < extraction.decisions.length
          ? extraction.risks.length + q.target_index
          : -1;
  const targetLabel = (q: Question): string | null => {
    if (q.target_type === "action" && q.target_index != null) return items[q.target_index]?.task ?? null;
    const li = logIndex(q);
    return li >= 0 ? log[li].title : null;
  };

  /** Applies an answer to the item it is about. Returns false when the answer needs Claude to re-read the notes. */
  const applyLocally = (q: Question, value: string): boolean => {
    if (q.field === "other") return false;
    if (q.target_type === "action" && q.target_index != null && items[q.target_index]) {
      const i = q.target_index;
      if (q.field === "owner") return patch(i, { owner: value }), true;
      if (q.field === "due_date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return patch(i, { due_date: value }), true;
      if (q.field === "keep") return patch(i, { keep: value !== "drop" }), true;
      return false;
    }
    const li = logIndex(q);
    if (li < 0) return false;
    if (q.field === "owner") return patchLog(li, { owner: value }), true;
    if (q.field === "due_date" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return patchLog(li, { dueDate: value }), true;
    if (q.field === "keep") return patchLog(li, { keep: value !== "drop" }), true;
    if (q.field === "type" && LOG_TYPES.includes(value) && log[li].type !== "decision")
      return patchLog(li, { type: value as RaiddType }), true;
    return false;
  };
  const answer = (i: number, value: string, label: string) =>
    setAnswers((a) => ({ ...a, [i]: { answer: label, local: applyLocally(questions[i], value) } }));

  const patch = (i: number, p: Partial<DraftAction>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const patchLog = (i: number, p: Partial<DraftLog>) => setLog((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const save = () => {
    const now = new Date().toISOString();
    const meetingId = uid();
    const keptLog = log.filter((l) => l.keep && l.title.trim());
    const meeting: Meeting = {
      id: meetingId,
      title: title.trim() || "Untitled meeting",
      date: date || null,
      attendees: extraction.attendees,
      summary,
      decisions: keptLog
        .filter((l) => l.type === "decision")
        .map((l) => ({ text: l.title, owner: l.owner, context: l.response })),
      risks: keptLog
        .filter((l) => l.type !== "decision")
        .map((l) => ({
          description: l.title,
          type: l.type as Exclude<RaiddType, "decision">,
          severity: l.severity,
          owner: l.owner,
          mitigation: l.response || null,
        })),
      openQuestions: extraction.open_questions,
      nextMeeting: extraction.next_meeting,
      source,
      rawNotes: notes,
      clarifications: clarifications.length ? clarifications : undefined,
      createdAt: now,
    };
    const actions: ActionItem[] = items
      .filter((x) => x.keep && x.task.trim())
      .map((x) => ({
        id: uid(),
        meetingId,
        task: x.task.trim(),
        owner: x.owner?.trim() || null,
        dueDate: x.due_date || null,
        priority: x.priority,
        status: "open",
        sourceQuote: x.source_quote,
        notes: "",
        createdAt: now,
        updatedAt: now,
      }));
    const updates = validUpdates
      .filter((u) => applyUpdates[u.id])
      .map((u) => ({ id: u.id, status: u.new_status, note: `${date || "Update"} (${meeting.title}): “${u.evidence}”` }));
    const entries: RaiddEntry[] = keptLog.map((l) => ({
      id: uid(),
      type: l.type,
      title: l.title.trim(),
      owner: l.owner?.trim() || null,
      dueDate: l.dueDate || null,
      severity: l.severity,
      status: "open",
      response: l.response,
      meetingId,
      sourceQuote: l.sourceQuote,
      fromCue: l.fromCue,
      history: [],
      createdAt: now,
      updatedAt: now,
    }));
    const raiddUpdates: RaiddUpdate[] = validLogUpdates
      .filter((u) => applyLog[u.id])
      .map((u) => ({
        id: u.id,
        status: u.new_status,
        severity: u.new_severity,
        owner: u.new_owner,
        dueDate: u.new_due_date,
        note: `${u.note} “${u.evidence}”`,
      }));
    onSave({ meeting, actions, updates, raidd: entries, raiddUpdates });
  };

  const kept = items.filter((i) => i.keep).length;
  const updatesKept =
    validUpdates.filter((u) => applyUpdates[u.id]).length + validLogUpdates.filter((u) => applyLog[u.id]).length;
  const logKept = log.filter((l) => l.keep).length;

  return (
    <section className="page">
      <header className="page-head sticky">
        <div>
          <p className="eyebrow">Review</p>
          <h1>Check what Claude found</h1>
        </div>
        <div className="row">
          <button className="btn quiet" onClick={onCancel}>
            Back
          </button>
          <button className="btn primary" onClick={save}>
            Save {plural(kept, "action")}
            {logKept ? ` + ${logKept} log ${logKept === 1 ? "entry" : "entries"}` : ""}
            {updatesKept ? ` + ${plural(updatesKept, "update")}` : ""}
          </button>
        </div>
      </header>

      {questions.length > 0 && (
        <section className="card questions">
          <h2>
            Claude has {questions.length === 1 ? "a question" : `${questions.length} questions`}
          </h2>
          <p className="muted small">Answers fill in the record below. Skip any you don't know.</p>
          <ol className="question-list">
            {questions.map((q, i) => (
              <QuestionRow
                key={i}
                q={q}
                about={targetLabel(q)}
                state={answers[i]}
                onAnswer={(v, label) => answer(i, v, label)}
                onSkip={() => setAnswers((a) => ({ ...a, [i]: "skipped" }))}
                onReset={() =>
                  setAnswers((a) => {
                    const { [i]: _, ...rest } = a;
                    return rest;
                  })
                }
              />
            ))}
          </ol>
          {needsRefine && (
            <div className="row wrap questions-foot">
              <button className="btn primary" disabled={refining} onClick={() => onRefine(clarifications)}>
                {refining ? "Claude is re-reading…" : "Update with my answers"}
              </button>
              <span className="muted small">Claude re-reads the notes with your answers. Edits you made below are replaced.</span>
            </div>
          )}
        </section>
      )}

      <div className="meeting-fields">
        <input className="title-input" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Meeting title" />
        <input type="date" className="date-input" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Meeting date" />
      </div>
      <textarea
        className="summary-input"
        rows={3}
        value={summary}
        onChange={(e) => setSummary(e.target.value)}
        aria-label="Summary"
      />

      <section className="block">
        <h2>
          Action items <span className="muted">{items.length}</span>
        </h2>
        <p className="hint-line">Untick anything that isn't a real commitment. Click an item to edit it.</p>
        {items.length === 0 && <p className="muted">No action items found.</p>}
        <ul className="task-list">
          {items.map((a, i) => (
            <li key={i} className={`task ${a.keep ? "" : "is-skipped"} ${editing === i ? "is-open" : ""}`}>
              <div className="task-main">
                <input
                  type="checkbox"
                  className="check"
                  checked={a.keep}
                  onChange={(e) => patch(i, { keep: e.target.checked })}
                  aria-label="Keep this action"
                />
                <button className="task-body" onClick={() => setEditing(editing === i ? null : i)} aria-expanded={editing === i}>
                  <span className="task-title">{a.task}</span>
                  <span className="task-meta">
                    <span>{a.owner || "Unassigned"}</span>
                    {a.due_date ? (
                      <>
                        <span>{formatDate(a.due_date)}</span>
                        <span>{dueLabel(a.due_date)}</span>
                      </>
                    ) : (
                      <span>No due date</span>
                    )}
                    {a.priority === "high" && <span className="tag tag-danger">High priority</span>}
                    {a.from_cue && <span className="tag tag-cue">Dictated</span>}
                    {a.confidence !== "high" && !a.from_cue && (
                      <span className="tag tag-warn">{a.confidence === "low" ? "Unsure" : "Implied"}</span>
                    )}
                  </span>
                </button>
                <span className="chevron" aria-hidden>
                  {editing === i ? "▴" : "▾"}
                </span>
              </div>
              {editing === i && (
                <div className="task-edit">
                  <label className="field">
                    <span>Task</span>
                    <textarea rows={2} value={a.task} onChange={(e) => patch(i, { task: e.target.value })} />
                  </label>
                  <div className="field-row">
                    <label className="field">
                      <span>Owner</span>
                      <input value={a.owner ?? ""} placeholder="Unassigned" onChange={(e) => patch(i, { owner: e.target.value })} />
                    </label>
                    <label className="field">
                      <span>Due</span>
                      <input type="date" value={a.due_date ?? ""} onChange={(e) => patch(i, { due_date: e.target.value || null })} />
                    </label>
                    <label className="field">
                      <span>Priority</span>
                      <select value={a.priority} onChange={(e) => patch(i, { priority: e.target.value as Priority })}>
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </label>
                  </div>
                  {a.source_quote && <blockquote>From the notes: “{a.source_quote}”</blockquote>}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {validUpdates.length > 0 && (
        <section className="block">
          <h2>
            Updates to existing actions <span className="muted">{validUpdates.length}</span>
          </h2>
          <ul className="task-list">
            {validUpdates.map((u) => {
              const a = openActions.find((x) => x.id === u.id)!;
              return (
                <li key={u.id} className={`task ${applyUpdates[u.id] ? "" : "is-skipped"}`}>
                  <label className="task-main">
                    <input
                      type="checkbox"
                      className="check"
                      checked={!!applyUpdates[u.id]}
                      onChange={(e) => setApplyUpdates((s) => ({ ...s, [u.id]: e.target.checked }))}
                    />
                    <span className="task-body static">
                      <span className="task-title">{a.task}</span>
                      <span className="task-meta">
                        <span>{a.owner ?? "Unassigned"}</span>
                        <span>
                          Mark as <strong>{STATUS_WORD[u.new_status]}</strong>
                        </span>
                      </span>
                      <span className="quote">“{u.evidence}”</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="block">
        <h2>
          New RAIDD log entries <span className="muted">{log.length}</span>
        </h2>
        <p className="hint-line">Risks, assumptions, issues, dependencies and decisions. Untick anything you don't want in the log.</p>
        {log.length === 0 && <p className="muted">Nothing new for the log.</p>}
        <ul className="task-list">
          {log.map((l, i) => (
            <li key={i} className={`task ${l.keep ? "" : "is-skipped"}`}>
              <label className="task-main">
                <input
                  type="checkbox"
                  className="check"
                  checked={l.keep}
                  onChange={(e) => patchLog(i, { keep: e.target.checked })}
                  aria-label="Add to the RAIDD log"
                />
                <span className="task-body static">
                  <span className="task-title">{l.title}</span>
                  <span className="task-meta">
                    <span className={`tag raidd-${l.type}`}>{RAIDD_LABEL[l.type].one}</span>
                    {l.type !== "decision" && (
                      <span>
                        <span className={`dot sev-${l.severity}`} /> {l.severity[0].toUpperCase() + l.severity.slice(1)} impact
                      </span>
                    )}
                    {l.owner && <span>{l.owner}</span>}
                    {l.dueDate && <span>{formatDate(l.dueDate)}</span>}
                    {l.fromCue && <span className="tag tag-cue">Dictated</span>}
                  </span>
                  {l.response && <span className="sub">{l.type === "decision" ? l.response : `Response: ${l.response}`}</span>}
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      {validLogUpdates.length > 0 && (
        <section className="block">
          <h2>
            Updates to the RAIDD log <span className="muted">{validLogUpdates.length}</span>
          </h2>
          <ul className="task-list">
            {validLogUpdates.map((u) => {
              const e = logById.get(u.id)!;
              const changes = [
                u.new_status && u.new_status !== e.status && (u.new_status === "closed" ? "Close" : "Reopen"),
                u.new_severity && u.new_severity !== e.severity && `Impact → ${u.new_severity}`,
                u.new_owner && u.new_owner !== e.owner && `Owner → ${u.new_owner}`,
                u.new_due_date && u.new_due_date !== e.dueDate && `Due → ${formatDate(u.new_due_date)}`,
              ].filter(Boolean);
              return (
                <li key={u.id} className={`task ${applyLog[u.id] ? "" : "is-skipped"}`}>
                  <label className="task-main">
                    <input
                      type="checkbox"
                      className="check"
                      checked={!!applyLog[u.id]}
                      onChange={(ev) => setApplyLog((s) => ({ ...s, [u.id]: ev.target.checked }))}
                    />
                    <span className="task-body static">
                      <span className="task-title">{e.title}</span>
                      <span className="task-meta">
                        <span className={`tag raidd-${e.type}`}>{RAIDD_LABEL[e.type].one}</span>
                        <span>{changes.length ? <strong>{changes.join(" · ")}</strong> : "Add a note"}</span>
                        {u.from_cue && <span className="tag tag-cue">Dictated</span>}
                      </span>
                      <span className="sub">{u.note}</span>
                      <span className="quote">“{u.evidence}”</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {extraction.open_questions.length > 0 && (
        <section className="block">
          <h2>
            Open questions <span className="muted">{extraction.open_questions.length}</span>
          </h2>
          <ul className="simple-list">
            {extraction.open_questions.map((q, i) => (
              <li key={i}>
                {q.question}
                {q.owner && <span className="sub">{q.owner}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

function QuestionRow({
  q,
  about,
  state,
  onAnswer,
  onSkip,
  onReset,
}: {
  q: Question;
  about: string | null;
  state: Answer | undefined;
  onAnswer: (value: string, label: string) => void;
  onSkip: () => void;
  onReset: () => void;
}) {
  const [other, setOther] = useState("");
  const [showOther, setShowOther] = useState(false);
  const isDate = q.field === "due_date";
  const freeAllowed = q.field !== "keep" && q.field !== "type";
  return (
    <li className={`question ${state ? "is-answered" : ""}`}>
      <span className="question-text">{q.question}</span>
      {about && <span className="sub">About: {about}</span>}
      {state === "skipped" ? (
        <span className="question-answer muted">
          Skipped ·{" "}
          <button className="link small" onClick={onReset}>
            Answer
          </button>
        </span>
      ) : state ? (
        <span className="question-answer">
          <span className="answer-check" aria-hidden>
            ✓
          </span>{" "}
          {state.answer}
          {!state.local && <span className="muted small"> (used when Claude re-reads)</span>} ·{" "}
          <button className="link small" onClick={onReset}>
            Change
          </button>
        </span>
      ) : (
        <div className="chip-options">
          {q.options.map((o, j) => (
            <button key={j} className="option" onClick={() => onAnswer(o.value, o.label)}>
              {o.label}
            </button>
          ))}
          {freeAllowed &&
            (showOther ? (
              <form
                className="other-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (other.trim()) onAnswer(other.trim(), isDate ? formatDate(other) : other.trim());
                }}
              >
                <input
                  autoFocus
                  type={isDate ? "date" : "text"}
                  value={other}
                  placeholder="Your answer"
                  onChange={(e) => setOther(e.target.value)}
                  aria-label="Your answer"
                />
                <button className="btn" type="submit" disabled={!other.trim()}>
                  OK
                </button>
              </form>
            ) : (
              <button className="option quiet" onClick={() => setShowOther(true)}>
                Other…
              </button>
            ))}
          <button className="link small" onClick={onSkip}>
            Skip
          </button>
        </div>
      )}
    </li>
  );
}
