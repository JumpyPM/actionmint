import { useMemo, useState } from "react";
import { daysFromToday, dueLabel, formatDate } from "../lib/dates";
import { exportRaiddCsv } from "../lib/export";
import { uid } from "../lib/storage";
import { Meeting, Priority, RAIDD_LABEL, RAIDD_TYPES, RaiddEntry, RaiddType } from "../lib/types";

interface Props {
  entries: RaiddEntry[];
  meetings: Meeting[];
  onSave: (e: RaiddEntry) => void;
  onDelete: (id: string) => void;
  onOpenMeeting: (id: string) => void;
}

type TypeView = "all" | RaiddType;
type StatusView = "open" | "closed" | "any";
const SEV_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

/** What the free-text "response" field means for each kind of entry. */
const RESPONSE_LABEL: Record<RaiddType, string> = {
  risk: "Mitigation",
  assumption: "How we'll confirm it",
  issue: "Resolution plan",
  dependency: "What we need, from whom",
  decision: "Rationale",
};
const statusWord = (e: RaiddEntry) =>
  e.type === "decision" ? (e.status === "open" ? "In effect" : "Superseded") : e.status === "open" ? "Open" : "Closed";

export function RaiddPanel({ entries, meetings, onSave, onDelete, onOpenMeeting }: Props) {
  const [type, setType] = useState<TypeView>("all");
  const [status, setStatus] = useState<StatusView>("open");
  const [owner, setOwner] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const meetingById = useMemo(() => new Map(meetings.map((m) => [m.id, m])), [meetings]);

  const matchesStatus = (e: RaiddEntry) => status === "any" || e.status === status;
  const counts = Object.fromEntries(
    (["all", ...RAIDD_TYPES] as TypeView[]).map((t) => [
      t,
      entries.filter((e) => (t === "all" || e.type === t) && matchesStatus(e)).length,
    ]),
  ) as Record<TypeView, number>;
  const owners = useMemo(
    () => [...new Set(entries.map((e) => e.owner ?? "Unassigned"))].sort((a, b) => a.localeCompare(b)),
    [entries],
  );

  const rows = entries
    .filter((e) => {
      if (type !== "all" && e.type !== type) return false;
      if (!matchesStatus(e)) return false;
      if (owner && (e.owner ?? "Unassigned") !== owner) return false;
      if (q && !`${e.title} ${e.owner ?? ""} ${e.response}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    })
    .sort(
      (a, b) =>
        Number(a.status === "closed") - Number(b.status === "closed") ||
        (a.type === "decision" ? 0 : SEV_RANK[a.severity]) - (b.type === "decision" ? 0 : SEV_RANK[b.severity]) ||
        (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
        b.createdAt.localeCompare(a.createdAt),
    );
  const groups = (type === "all" ? RAIDD_TYPES : [type])
    .map((t) => ({ t, items: rows.filter((r) => r.type === t) }))
    .filter((g) => g.items.length);

  const add = () => {
    const now = new Date().toISOString();
    const e: RaiddEntry = {
      id: uid(),
      type: type === "all" ? "risk" : type,
      title: "",
      owner: null,
      dueDate: null,
      severity: "medium",
      status: "open",
      response: "",
      meetingId: null,
      sourceQuote: "",
      fromCue: false,
      history: [],
      createdAt: now,
      updatedAt: now,
    };
    onSave(e);
    setStatus("open");
    setEditing(e.id);
  };

  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>RAIDD log</h1>
          <p className="lede">
            Risks, assumptions, issues, dependencies and decisions from all your meetings, kept up to date as new meetings
            come in.
          </p>
        </div>
        <div className="row">
          <button className="btn quiet" disabled={!rows.length} onClick={() => exportRaiddCsv(rows, meetings)}>
            Export CSV
          </button>
          <button className="btn" onClick={add}>
            + Add entry
          </button>
        </div>
      </header>

      <div className="toolbar">
        <div className="pills" role="tablist">
          {(["all", ...RAIDD_TYPES] as TypeView[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={type === t}
              className={type === t ? "pill on" : "pill"}
              onClick={() => setType(t)}
            >
              {t === "all" ? "All" : RAIDD_LABEL[t].many}
              <span className="pill-n">{counts[t]}</span>
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <input className="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={status} onChange={(e) => setStatus(e.target.value as StatusView)} aria-label="Status">
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="any">Open and closed</option>
          </select>
          <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Owner">
            <option value="">Everyone</option>
            {owners.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="empty">
          The log fills in automatically when you add a meeting. Tip: say it out loud in the meeting, for example “add a
          risk: the vendor may slip, owner Peter, review by 12 June”.
        </div>
      ) : rows.length === 0 ? (
        <div className="empty">Nothing here.</div>
      ) : (
        groups.map((g) => (
          <div key={g.t} className="group">
            {groups.length > 1 && (
              <h3 className="group-title">
                {RAIDD_LABEL[g.t].many} <span className="muted">{g.items.length}</span>
              </h3>
            )}
            <ul className="task-list">
              {g.items.map((e) => (
                <RaiddRow
                  key={e.id}
                  e={e}
                  meeting={e.meetingId ? meetingById.get(e.meetingId) : undefined}
                  meetingById={meetingById}
                  open={editing === e.id}
                  onToggle={() => setEditing(editing === e.id ? null : e.id)}
                  onUpdate={(p) => onSave({ ...e, ...p })}
                  onDelete={() => {
                    if (confirm("Delete this entry from the log?")) {
                      onDelete(e.id);
                      setEditing(null);
                    }
                  }}
                  onOpenMeeting={onOpenMeeting}
                />
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function RaiddRow({
  e,
  meeting,
  meetingById,
  open,
  onToggle,
  onUpdate,
  onDelete,
  onOpenMeeting,
}: {
  e: RaiddEntry;
  meeting: Meeting | undefined;
  meetingById: Map<string, Meeting>;
  open: boolean;
  onToggle: () => void;
  onUpdate: (p: Partial<RaiddEntry>) => void;
  onDelete: () => void;
  onOpenMeeting: (id: string) => void;
}) {
  const closed = e.status === "closed";
  const overdue = !closed && !!e.dueDate && daysFromToday(e.dueDate) < 0;
  const last = e.history[e.history.length - 1];
  return (
    <li className={`task ${closed ? "is-done" : ""} ${open ? "is-open" : ""}`}>
      <div className="task-main">
        <span
          className={`dot sev-${e.type === "decision" ? "none" : e.severity} raidd-dot`}
          title={e.type === "decision" ? "Decision" : `${e.severity} impact`}
        />
        <button className="task-body" onClick={onToggle} aria-expanded={open}>
          <span className="task-title">{e.title || <span className="muted">New entry: click to describe it</span>}</span>
          <span className="task-meta">
            <span className={`tag raidd-${e.type}`}>{RAIDD_LABEL[e.type].one}</span>
            <span>{e.owner ?? "No owner"}</span>
            {e.dueDate && !closed && <span className={overdue ? "text-warn" : ""}>{dueLabel(e.dueDate)}</span>}
            {e.type !== "decision" && e.severity === "high" && !closed && <span className="tag tag-danger">High impact</span>}
            {closed && <span className="tag">{statusWord(e)}</span>}
            {e.fromCue && <span className="tag tag-cue">Dictated</span>}
            {last && <span className="nudged">Updated {formatDate(last.date)}</span>}
          </span>
        </button>
        <span className="chevron" aria-hidden>
          {open ? "▴" : "▾"}
        </span>
      </div>

      {open && (
        <div className="task-edit">
          <label className="field">
            <span>Description</span>
            <textarea rows={2} value={e.title} autoFocus={!e.title} onChange={(ev) => onUpdate({ title: ev.target.value })} />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Type</span>
              <select value={e.type} onChange={(ev) => onUpdate({ type: ev.target.value as RaiddType })}>
                {RAIDD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {RAIDD_LABEL[t].one}
                  </option>
                ))}
              </select>
            </label>
            {e.type !== "decision" && (
              <label className="field">
                <span>Impact</span>
                <select value={e.severity} onChange={(ev) => onUpdate({ severity: ev.target.value as Priority })}>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
            )}
            <label className="field">
              <span>Owner</span>
              <input value={e.owner ?? ""} placeholder="No owner" onChange={(ev) => onUpdate({ owner: ev.target.value || null })} />
            </label>
            <label className="field">
              <span>{e.type === "decision" ? "Review by" : "Due / review by"}</span>
              <input type="date" value={e.dueDate ?? ""} onChange={(ev) => onUpdate({ dueDate: ev.target.value || null })} />
            </label>
            <label className="field">
              <span>Status</span>
              <select value={e.status} onChange={(ev) => onUpdate({ status: ev.target.value as RaiddEntry["status"] })}>
                <option value="open">{e.type === "decision" ? "In effect" : "Open"}</option>
                <option value="closed">{e.type === "decision" ? "Superseded" : "Closed"}</option>
              </select>
            </label>
          </div>
          <label className="field">
            <span>{RESPONSE_LABEL[e.type]}</span>
            <textarea rows={2} value={e.response} onChange={(ev) => onUpdate({ response: ev.target.value })} />
          </label>
          {e.sourceQuote && <blockquote>“{e.sourceQuote}”</blockquote>}
          {e.history.length > 0 && (
            <div className="history">
              <span className="history-title">History</span>
              <ul>
                {e.history.map((h, i) => {
                  const m = h.meetingId ? meetingById.get(h.meetingId) : undefined;
                  return (
                    <li key={i}>
                      <span className="muted">{formatDate(h.date)}</span> {h.note}
                      {m && (
                        <>
                          {" "}
                          <button className="link small" onClick={() => onOpenMeeting(m.id)}>
                            {m.title}
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <div className="task-edit-foot">
            {meeting ? (
              <button className="link" onClick={() => onOpenMeeting(meeting.id)}>
                Raised in: {meeting.title}
                {meeting.date ? ` (${formatDate(meeting.date)})` : ""}
              </button>
            ) : (
              <span className="muted small">Added by hand</span>
            )}
            <button className="link danger" onClick={onDelete}>
              Delete entry
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
