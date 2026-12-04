import { useState } from "react";
import { dueLabel, formatDate } from "../lib/dates";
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
  onNew: () => void;
}

export function MeetingsPanel({ settings, meetings, actions, openId, setOpenId, onUpdateAction, onDeleteMeeting, onNew }: Props) {
  const [followUp, setFollowUp] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const meeting = meetings.find((m) => m.id === openId);

  if (!meeting) {
    const sorted = [...meetings].sort((a, b) => (b.date ?? b.createdAt).localeCompare(a.date ?? a.createdAt));
    return (
      <section className="page">
        <header className="page-head">
          <div>
            <h1>Meetings</h1>
            <p className="lede">
              {meetings.length} meeting{meetings.length === 1 ? "" : "s"} captured
            </p>
          </div>
          <button className="btn primary" onClick={onNew}>
            + New meeting
          </button>
        </header>
        {sorted.length === 0 && (
          <div className="empty">
            No meetings captured yet.{" "}
            <button className="link" onClick={onNew}>
              Add your first meeting
            </button>
          </div>
        )}
        <ul className="meeting-list">
          {sorted.map((m) => {
            const mine = actions.filter((a) => a.meetingId === m.id);
            const open = mine.filter((a) => a.status !== "done").length;
            return (
              <li key={m.id}>
                <button onClick={() => setOpenId(m.id)}>
                  <span className="meeting-date">{m.date ? formatDate(m.date) : "No date"}</span>
                  <span className="meeting-main">
                    <span className="task-title">{m.title}</span>
                    <span className="preview">{m.summary}</span>
                  </span>
                  <span className="meeting-count">
                    {open ? `${open} open` : mine.length ? "All done" : ""}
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
    <section className="page narrow">
      <button className="link small back" onClick={() => setOpenId(null)}>
        ← All meetings
      </button>
      <header className="page-head">
        <div>
          <p className="eyebrow">{meeting.date ? formatDate(meeting.date) : "No date"}</p>
          <h1>{meeting.title}</h1>
          {meeting.attendees.length > 0 && <p className="lede">{meeting.attendees.join(", ")}</p>}
        </div>
        <button className="btn primary" onClick={() => setFollowUp(true)}>
          Draft follow-up email
        </button>
      </header>

      <p className="summary">{meeting.summary}</p>
      {meeting.nextMeeting && <p className="hint-line">Next meeting: {meeting.nextMeeting}</p>}

      <section className="block">
        <h2>
          Action items <span className="muted">{mine.length}</span>
        </h2>
        {mine.length === 0 && <p className="muted">None.</p>}
        <ul className="task-list">
          {mine.map((a) => {
            const done = a.status === "done";
            return (
              <li key={a.id} className={`task ${done ? "is-done" : ""}`}>
                <div className="task-main">
                  <button
                    className={`tick ${done ? "on" : ""}`}
                    aria-label={done ? "Mark as not done" : "Mark as done"}
                    onClick={() => onUpdateAction(a.id, { status: (done ? "open" : "done") as ActionStatus })}
                  />
                  <span className="task-body static">
                    <span className="task-title">{a.task}</span>
                    <span className="task-meta">
                      <span>{a.owner ?? "Unassigned"}</span>
                      {!done && <span>{dueLabel(a.dueDate)}</span>}
                      {a.status === "in_progress" && <span className="tag">In progress</span>}
                      {a.status === "blocked" && <span className="tag tag-danger">Blocked</span>}
                    </span>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {meeting.decisions.length > 0 && (
        <section className="block">
          <h2>
            Decisions <span className="muted">{meeting.decisions.length}</span>
          </h2>
          <ul className="simple-list">
            {meeting.decisions.map((d, i) => (
              <li key={i}>
                {d.text}
                {d.context && <span className="sub">{d.context}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {meeting.risks.length > 0 && (
        <section className="block">
          <h2>
            Risks & issues <span className="muted">{meeting.risks.length}</span>
          </h2>
          <ul className="simple-list">
            {meeting.risks.map((r, i) => (
              <li key={i}>
                <span className={`dot sev-${r.severity}`} title={`${r.severity} severity`} />
                {r.description}
                {(r.owner || r.mitigation) && (
                  <span className="sub">
                    {[r.owner, r.mitigation && `Mitigation: ${r.mitigation}`].filter(Boolean).join(" · ")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {meeting.openQuestions.length > 0 && (
        <section className="block">
          <h2>
            Open questions <span className="muted">{meeting.openQuestions.length}</span>
          </h2>
          <ul className="simple-list">
            {meeting.openQuestions.map((q, i) => (
              <li key={i}>
                {q.question}
                {q.owner && <span className="sub">{q.owner}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {meeting.clarifications && meeting.clarifications.length > 0 && (
        <section className="block">
          <h2>
            Your clarifications <span className="muted">{meeting.clarifications.length}</span>
          </h2>
          <ul className="simple-list">
            {meeting.clarifications.map((c, i) => (
              <li key={i}>
                {c.question}
                <span className="sub">{c.answer}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="page-foot">
        <button className="link" onClick={() => setShowNotes((s) => !s)}>
          {showNotes ? "Hide original notes" : "Show original notes"}
        </button>
        <button className="link" onClick={() => exportMeetingMarkdown(meeting, mine)}>
          Download minutes
        </button>
        <button
          className="link danger"
          onClick={() => {
            if (confirm("Delete this meeting and its action items?")) {
              onDeleteMeeting(meeting.id);
              setOpenId(null);
            }
          }}
        >
          Delete meeting
        </button>
      </div>
      {showNotes && <pre className="raw">{meeting.rawNotes}</pre>}

      {followUp && <FollowUpDialog settings={settings} meeting={meeting} actions={mine} onClose={() => setFollowUp(false)} />}
    </section>
  );
}
