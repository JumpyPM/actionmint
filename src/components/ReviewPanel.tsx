import { useState } from "react";
import { Extraction } from "../lib/claude";
import { dueLabel, formatDate } from "../lib/dates";
import { uid } from "../lib/storage";
import { ActionItem, Meeting, Priority } from "../lib/types";

interface Props {
  extraction: Extraction;
  notes: string;
  source: Meeting["source"];
  openActions: ActionItem[];
  onCancel: () => void;
  onSave: (m: Meeting, a: ActionItem[], updates: { id: string; status: ActionItem["status"]; note: string }[]) => void;
}

type DraftAction = Extraction["action_items"][number] & { keep: boolean };
const STATUS_WORD = { done: "Done", in_progress: "In progress", blocked: "Blocked" } as const;

export function ReviewPanel({ extraction, notes, source, openActions, onCancel, onSave }: Props) {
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

  const patch = (i: number, p: Partial<DraftAction>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  const save = () => {
    const now = new Date().toISOString();
    const meetingId = uid();
    const meeting: Meeting = {
      id: meetingId,
      title: title.trim() || "Untitled meeting",
      date: date || null,
      attendees: extraction.attendees,
      summary,
      decisions: extraction.decisions,
      risks: extraction.risks,
      openQuestions: extraction.open_questions,
      nextMeeting: extraction.next_meeting,
      source,
      rawNotes: notes,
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
    onSave(meeting, actions, updates);
  };

  const kept = items.filter((i) => i.keep).length;
  const updatesKept = validUpdates.filter((u) => applyUpdates[u.id]).length;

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
            Save {kept} action{kept === 1 ? "" : "s"}
            {updatesKept ? ` + ${updatesKept} update${updatesKept === 1 ? "" : "s"}` : ""}
          </button>
        </div>
      </header>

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
                    {a.confidence !== "high" && (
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

      <div className="two-col">
        <section className="block">
          <h2>
            Decisions <span className="muted">{extraction.decisions.length}</span>
          </h2>
          {extraction.decisions.length === 0 && <p className="muted">None recorded.</p>}
          <ul className="simple-list">
            {extraction.decisions.map((d, i) => (
              <li key={i}>
                {d.text}
                {d.context && <span className="sub">{d.context}</span>}
              </li>
            ))}
          </ul>
        </section>
        <section className="block">
          <h2>
            Risks & issues <span className="muted">{extraction.risks.length}</span>
          </h2>
          {extraction.risks.length === 0 && <p className="muted">None recorded.</p>}
          <ul className="simple-list">
            {extraction.risks.map((r, i) => (
              <li key={i}>
                <span className={`dot sev-${r.severity}`} title={`${r.severity} severity`} />
                {r.description}
                {r.mitigation && <span className="sub">Mitigation: {r.mitigation}</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>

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
