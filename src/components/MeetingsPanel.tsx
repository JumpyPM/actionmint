import { useState } from "react";
import { exportMeetingMarkdown } from "../lib/export";
import { ActionItem, ActionStatus, Meeting, Settings } from "../lib/types";
import { FollowUpDialog } from "./FollowUpDialog";

interface Props {
  settings: Settings;
  meetings: Meeting[];
  actions: ActionItem[];
  openId: string | null;
  setOpenId: (id: string | null) => void;
  onUpdateAction: (id: string, patch: Partial<ActionItem>) => void;
  onDeleteMeeting: (id: string) => void;
}

export function MeetingsPanel({ settings, meetings, actions, openId, setOpenId, onUpdateAction, onDeleteMeeting }: Props) {
  const [followUp, setFollowUp] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const meeting = meetings.find((m) => m.id === openId);

  if (!meeting) {
    const sorted = [...meetings].sort((a, b) => (b.date ?? b.createdAt).localeCompare(a.date ?? a.createdAt));
    return (
      <section className="panel">
        <div className="panel-head">
          <div>
            <h1>Meetings</h1>
            <p className="muted">Every captured meeting with its summary, decisions, risks and actions.</p>
          </div>
        </div>
        {sorted.length === 0 && <div className="empty">No meetings captured yet.</div>}
        <ul className="meeting-list">
          {sorted.map((m) => {
            const mine = actions.filter((a) => a.meetingId === m.id);
            const open = mine.filter((a) => a.status !== "done").length;
            return (
              <li key={m.id}>
                <button onClick={() => setOpenId(m.id)}>
                  <div className="row between">
                    <strong>{m.title}</strong>
                    <span className="muted small">{m.date ?? new Date(m.createdAt).toLocaleDateString()}</span>
                  </div>
                  <span className="preview">{m.summary}</span>
                  <span className="small muted">
                    {mine.length} actions ({open} open) · {m.decisions.length} decisions · {m.risks.length} risks
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  const mine = actions.filter((a) => a.meetingId === meeting.id);

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <button className="link small" onClick={() => setOpenId(null)}>
            ← All meetings
          </button>
          <h1>{meeting.title}</h1>
          <p className="muted">
            {meeting.date ?? "No date"}
            {meeting.attendees.length ? ` · ${meeting.attendees.join(", ")}` : ""}
          </p>
        </div>
        <div className="row wrap">
          <button className="btn primary" onClick={() => setFollowUp(true)}>
            Draft follow-up email
          </button>
          <button className="btn ghost" onClick={() => exportMeetingMarkdown(meeting, mine)}>
            Export minutes (.md)
          </button>
          <button
            className="btn ghost danger"
            onClick={() => {
              if (confirm("Delete this meeting and its action items?")) {
                onDeleteMeeting(meeting.id);
                setOpenId(null);
              }
            }}
          >
            Delete
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Summary</h2>
        <p>{meeting.summary}</p>
        {meeting.nextMeeting && <p className="muted small">Next meeting: {meeting.nextMeeting}</p>}
      </div>

      <h2>Action items</h2>
      {mine.length === 0 && <p className="muted">None.</p>}
      <ul className="plain checklist">
        {mine.map((a) => (
          <li key={a.id} className={a.status === "done" ? "done" : ""}>
            <input
              type="checkbox"
              checked={a.status === "done"}
              onChange={(e) => onUpdateAction(a.id, { status: (e.target.checked ? "done" : "open") as ActionStatus })}
            />
            <div>
              <span>{a.task}</span>
              <div className="muted small">
                {a.owner ?? "Unassigned"}
                {a.dueDate ? ` · due ${a.dueDate}` : ""} · {a.priority} · {a.status.replace("_", " ")}
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="grid-2">
        <div>
          <h2>Decisions</h2>
          {meeting.decisions.length === 0 && <p className="muted">None recorded.</p>}
          <ul className="plain">
            {meeting.decisions.map((d, i) => (
              <li key={i}>
                <strong>{d.text}</strong>
                {d.context && <div className="muted small">{d.context}</div>}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2>Risks, issues & dependencies</h2>
          {meeting.risks.length === 0 && <p className="muted">None recorded.</p>}
          <ul className="plain">
            {meeting.risks.map((r, i) => (
              <li key={i}>
                <span className={`tag sev-${r.severity}`}>
                  {r.type} · {r.severity}
                </span>{" "}
                {r.description}
                {r.owner && <span className="muted"> — {r.owner}</span>}
                {r.mitigation && <div className="muted small">Mitigation: {r.mitigation}</div>}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {meeting.openQuestions.length > 0 && (
        <>
          <h2>Open questions</h2>
          <ul className="plain">
            {meeting.openQuestions.map((q, i) => (
              <li key={i}>
                {q.question} {q.owner && <span className="muted">— {q.owner}</span>}
              </li>
            ))}
          </ul>
        </>
      )}

      <button className="link small" onClick={() => setShowNotes((s) => !s)}>
        {showNotes ? "Hide" : "Show"} original notes
      </button>
      {showNotes && <pre className="raw">{meeting.rawNotes}</pre>}

      {followUp && <FollowUpDialog settings={settings} meeting={meeting} actions={mine} onClose={() => setFollowUp(false)} />}
    </section>
  );
}
