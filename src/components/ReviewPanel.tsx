import { useState } from "react";
import { Extraction } from "../lib/claude";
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

export function ReviewPanel({ extraction, notes, source, openActions, onCancel, onSave }: Props) {
  const [title, setTitle] = useState(extraction.title);
  const [date, setDate] = useState(extraction.meeting_date ?? "");
  const [summary, setSummary] = useState(extraction.summary);
  const [items, setItems] = useState<DraftAction[]>(
    extraction.action_items.map((a) => ({ ...a, keep: a.confidence !== "low" })),
  );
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

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h1>Review before saving</h1>
          <p className="muted">Edit anything Claude got wrong. Unticked items are not saved. Low-confidence items start unticked.</p>
        </div>
        <div className="row">
          <button className="btn ghost" onClick={onCancel}>
            Back to notes
          </button>
          <button className="btn primary" onClick={save}>
            Save meeting & {kept} action{kept === 1 ? "" : "s"}
          </button>
        </div>
      </div>

      <div className="grid-2">
        <label className="field">
          <span>Title</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>Summary</span>
        <textarea rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} />
      </label>

      <h2>Action items ({items.length})</h2>
      {items.length === 0 && <p className="muted">No action items found.</p>}
      <div className="review-list">
        {items.map((a, i) => (
          <div key={i} className={a.keep ? "review-item" : "review-item off"}>
            <input type="checkbox" checked={a.keep} onChange={(e) => patch(i, { keep: e.target.checked })} aria-label="Keep" />
            <div className="grow">
              <input className="task-input" value={a.task} onChange={(e) => patch(i, { task: e.target.value })} />
              <div className="row wrap">
                <input
                  className="owner"
                  placeholder="Owner"
                  value={a.owner ?? ""}
                  onChange={(e) => patch(i, { owner: e.target.value })}
                />
                <input type="date" value={a.due_date ?? ""} onChange={(e) => patch(i, { due_date: e.target.value || null })} />
                <select value={a.priority} onChange={(e) => patch(i, { priority: e.target.value as Priority })}>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                {a.confidence !== "high" && <span className={`tag conf-${a.confidence}`}>{a.confidence} confidence</span>}
              </div>
              {a.source_quote && <blockquote>“{a.source_quote}”</blockquote>}
            </div>
          </div>
        ))}
      </div>

      {validUpdates.length > 0 && (
        <>
          <h2>Updates to existing actions</h2>
          <div className="review-list">
            {validUpdates.map((u) => {
              const a = openActions.find((x) => x.id === u.id)!;
              return (
                <label key={u.id} className="review-item">
                  <input
                    type="checkbox"
                    checked={!!applyUpdates[u.id]}
                    onChange={(e) => setApplyUpdates((s) => ({ ...s, [u.id]: e.target.checked }))}
                  />
                  <div className="grow">
                    <div>
                      <strong>{a.task}</strong> <span className="muted">({a.owner ?? "unassigned"})</span>
                    </div>
                    <div>
                      <span className={`status s-${a.status}`}>{a.status.replace("_", " ")}</span> →{" "}
                      <span className={`status s-${u.new_status}`}>{u.new_status.replace("_", " ")}</span>
                    </div>
                    <blockquote>“{u.evidence}”</blockquote>
                  </div>
                </label>
              );
            })}
          </div>
        </>
      )}

      <div className="grid-2">
        <div>
          <h2>Decisions ({extraction.decisions.length})</h2>
          <ul className="plain">
            {extraction.decisions.map((d, i) => (
              <li key={i}>
                <strong>{d.text}</strong>
                {d.context && <div className="muted small">{d.context}</div>}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2>Risks, issues & dependencies ({extraction.risks.length})</h2>
          <ul className="plain">
            {extraction.risks.map((r, i) => (
              <li key={i}>
                <span className={`tag sev-${r.severity}`}>
                  {r.type} · {r.severity}
                </span>{" "}
                {r.description}
                {r.mitigation && <div className="muted small">Mitigation: {r.mitigation}</div>}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {extraction.open_questions.length > 0 && (
        <>
          <h2>Open questions</h2>
          <ul className="plain">
            {extraction.open_questions.map((q, i) => (
              <li key={i}>
                {q.question} {q.owner && <span className="muted">— {q.owner}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
