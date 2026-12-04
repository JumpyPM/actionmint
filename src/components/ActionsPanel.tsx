import { useMemo, useState } from "react";
import { daysFromToday, dueLabel, formatDate } from "../lib/dates";
import { exportActionsCsv } from "../lib/export";
import { ActionItem, ActionStatus, Meeting, Priority } from "../lib/types";

interface Props {
  actions: ActionItem[];
  meetings: Meeting[];
  onUpdate: (id: string, patch: Partial<ActionItem>) => void;
  onDelete: (id: string) => void;
  onOpenMeeting: (id: string) => void;
}

type View = "open" | "overdue" | "week" | "blocked" | "done";
const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const STATUS_LABEL: Record<ActionStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  blocked: "Blocked",
  done: "Done",
};

const isOpen = (a: ActionItem) => a.status !== "done";
const isOverdue = (a: ActionItem) => isOpen(a) && !!a.dueDate && daysFromToday(a.dueDate) < 0;
const isThisWeek = (a: ActionItem) =>
  isOpen(a) && !!a.dueDate && daysFromToday(a.dueDate) >= 0 && daysFromToday(a.dueDate) <= 7;

function nudgedLabel(iso: string): string {
  const n = -daysFromToday(iso.slice(0, 10));
  return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`;
}

function group(a: ActionItem): string {
  if (a.status === "done") return "Done";
  if (!a.dueDate) return "No due date";
  const n = daysFromToday(a.dueDate);
  if (n < 0) return "Overdue";
  if (n <= 7) return "Next 7 days";
  return "Later";
}
const GROUP_ORDER = ["Overdue", "Next 7 days", "Later", "No due date", "Done"];

export function ActionsPanel({ actions, meetings, onUpdate, onDelete, onOpenMeeting }: Props) {
  const [view, setView] = useState<View>("open");
  const [owner, setOwner] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const meetingById = useMemo(() => new Map(meetings.map((m) => [m.id, m])), [meetings]);

  const counts: Record<View, number> = {
    open: actions.filter(isOpen).length,
    overdue: actions.filter(isOverdue).length,
    week: actions.filter(isThisWeek).length,
    blocked: actions.filter((a) => a.status === "blocked").length,
    done: actions.filter((a) => a.status === "done").length,
  };
  const views: { id: View; label: string }[] = [
    { id: "open", label: "Open" },
    { id: "overdue", label: "Overdue" },
    { id: "week", label: "Next 7 days" },
    { id: "blocked", label: "Blocked" },
    { id: "done", label: "Done" },
  ];

  const owners = useMemo(
    () => [...new Set(actions.map((a) => a.owner ?? "Unassigned"))].sort((a, b) => a.localeCompare(b)),
    [actions],
  );

  const rows = actions
    .filter((a) => {
      if (view === "open" && !isOpen(a)) return false;
      if (view === "overdue" && !isOverdue(a)) return false;
      if (view === "week" && !isThisWeek(a)) return false;
      if (view === "blocked" && a.status !== "blocked") return false;
      if (view === "done" && a.status !== "done") return false;
      if (owner && (a.owner ?? "Unassigned") !== owner) return false;
      if (q && !`${a.task} ${a.owner ?? ""} ${a.notes}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    })
    .sort(
      (a, b) =>
        (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
    );

  const groups = GROUP_ORDER.map((name) => ({ name, items: rows.filter((r) => group(r) === name) })).filter(
    (g) => g.items.length,
  );

  return (
    <section className="page">
      <header className="page-head">
        <div>
          <h1>Actions</h1>
        </div>
        <button className="btn quiet" disabled={!rows.length} onClick={() => exportActionsCsv(rows, meetings)}>
          Export CSV
        </button>
      </header>

      <div className="toolbar">
        <div className="pills" role="tablist">
          {views.map((v) => (
            <button
              key={v.id}
              role="tab"
              aria-selected={view === v.id}
              className={view === v.id ? "pill on" : "pill"}
              onClick={() => setView(v.id)}
            >
              {v.label}
              <span className={`pill-n ${v.id === "overdue" && counts.overdue ? "warn" : ""}`}>{counts[v.id]}</span>
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <input className="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Owner">
            <option value="">Everyone</option>
            {owners.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
      </div>

      {actions.length === 0 ? (
        <div className="empty">No actions yet. Add one under Meetings → New meeting to get started.</div>
      ) : rows.length === 0 ? (
        <div className="empty">Nothing here.</div>
      ) : (
        groups.map((g) => (
          <div key={g.name} className="group">
            {groups.length > 1 && (
              <h3 className={`group-title ${g.name === "Overdue" ? "text-warn" : ""}`}>
                {g.name} <span className="muted">{g.items.length}</span>
              </h3>
            )}
            <ul className="task-list">
              {g.items.map((a) => (
                <ActionRow
                  key={a.id}
                  a={a}
                  meeting={meetingById.get(a.meetingId)}
                  open={editing === a.id}
                  onToggle={() => setEditing(editing === a.id ? null : a.id)}
                  onUpdate={(p) => onUpdate(a.id, p)}
                  onDelete={() => {
                    if (confirm("Delete this action?")) {
                      onDelete(a.id);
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

function ActionRow({
  a,
  meeting,
  open,
  onToggle,
  onUpdate,
  onDelete,
  onOpenMeeting,
}: {
  a: ActionItem;
  meeting: Meeting | undefined;
  open: boolean;
  onToggle: () => void;
  onUpdate: (p: Partial<ActionItem>) => void;
  onDelete: () => void;
  onOpenMeeting: (id: string) => void;
}) {
  const done = a.status === "done";
  const overdue = isOverdue(a);
  return (
    <li className={`task ${done ? "is-done" : ""} ${open ? "is-open" : ""}`}>
      <div className="task-main">
        <button
          className={`tick ${done ? "on" : ""}`}
          aria-label={done ? "Mark as not done" : "Mark as done"}
          title={done ? "Mark as not done" : "Mark as done"}
          onClick={() => onUpdate({ status: done ? "open" : "done" })}
        />
        <button className="task-body" onClick={onToggle} aria-expanded={open}>
          <span className="task-title">{a.task}</span>
          <span className="task-meta">
            <span>{a.owner ?? "Unassigned"}</span>
            {!done && <span className={overdue ? "text-warn" : ""}>{dueLabel(a.dueDate)}</span>}
            {a.status === "in_progress" && <span className="tag">In progress</span>}
            {a.status === "blocked" && <span className="tag tag-danger">Blocked</span>}
            {a.priority === "high" && !done && <span className="tag tag-danger">High priority</span>}
            {a.lastNudgedAt && !done && <span className="nudged">Checked in {nudgedLabel(a.lastNudgedAt)}</span>}
          </span>
        </button>
        <span className="chevron" aria-hidden>
          {open ? "▴" : "▾"}
        </span>
      </div>

      {open && (
        <div className="task-edit">
          <label className="field">
            <span>Task</span>
            <textarea rows={2} value={a.task} onChange={(e) => onUpdate({ task: e.target.value })} />
          </label>
          <div className="field-row">
            <label className="field">
              <span>Owner</span>
              <input value={a.owner ?? ""} placeholder="Unassigned" onChange={(e) => onUpdate({ owner: e.target.value || null })} />
            </label>
            <label className="field">
              <span>Due</span>
              <input type="date" value={a.dueDate ?? ""} onChange={(e) => onUpdate({ dueDate: e.target.value || null })} />
            </label>
            <label className="field">
              <span>Status</span>
              <select value={a.status} onChange={(e) => onUpdate({ status: e.target.value as ActionStatus })}>
                {Object.entries(STATUS_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Priority</span>
              <select value={a.priority} onChange={(e) => onUpdate({ priority: e.target.value as Priority })}>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
          </div>
          <label className="field">
            <span>Notes</span>
            <textarea rows={2} value={a.notes} onChange={(e) => onUpdate({ notes: e.target.value })} />
          </label>
          {a.sourceQuote && <blockquote>“{a.sourceQuote}”</blockquote>}
          <div className="task-edit-foot">
            {meeting ? (
              <button className="link" onClick={() => onOpenMeeting(meeting.id)}>
                From: {meeting.title}
                {meeting.date ? ` (${formatDate(meeting.date)})` : ""}
              </button>
            ) : (
              <span />
            )}
            <button className="link danger" onClick={onDelete}>
              Delete action
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
