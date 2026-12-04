import { useMemo, useState } from "react";
import { exportActionsCsv } from "../lib/export";
import { today } from "../lib/storage";
import { ActionItem, ActionStatus, Meeting, Priority } from "../lib/types";

interface Props {
  actions: ActionItem[];
  meetings: Meeting[];
  onUpdate: (id: string, patch: Partial<ActionItem>) => void;
  onDelete: (id: string) => void;
  onOpenMeeting: (id: string) => void;
}

type View = "open" | "overdue" | "week" | "done" | "all";
const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

function addDays(iso: string, n: number) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export function ActionsPanel({ actions, meetings, onUpdate, onDelete, onOpenMeeting }: Props) {
  const [view, setView] = useState<View>("open");
  const [owner, setOwner] = useState("");
  const [q, setQ] = useState("");
  const t = today();
  const weekEnd = addDays(t, 7);
  const meetingById = useMemo(() => new Map(meetings.map((m) => [m.id, m])), [meetings]);

  const isOverdue = (a: ActionItem) => a.status !== "done" && !!a.dueDate && a.dueDate < t;
  const stats = {
    open: actions.filter((a) => a.status !== "done").length,
    overdue: actions.filter(isOverdue).length,
    week: actions.filter((a) => a.status !== "done" && a.dueDate && a.dueDate >= t && a.dueDate <= weekEnd).length,
    blocked: actions.filter((a) => a.status === "blocked").length,
    done: actions.filter((a) => a.status === "done").length,
  };

  const owners = useMemo(
    () => [...new Set(actions.map((a) => a.owner ?? "Unassigned"))].sort((a, b) => a.localeCompare(b)),
    [actions],
  );

  const rows = actions
    .filter((a) => {
      if (view === "open" && a.status === "done") return false;
      if (view === "done" && a.status !== "done") return false;
      if (view === "overdue" && !isOverdue(a)) return false;
      if (view === "week" && !(a.status !== "done" && a.dueDate && a.dueDate >= t && a.dueDate <= weekEnd)) return false;
      if (owner && (a.owner ?? "Unassigned") !== owner) return false;
      if (q && !`${a.task} ${a.owner} ${a.notes}`.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    })
    .sort(
      (a, b) =>
        Number(a.status === "done") - Number(b.status === "done") ||
        (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
        PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority],
    );

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h1>Action tracker</h1>
          <p className="muted">Everything committed to across your meetings. Edit inline; changes save automatically.</p>
        </div>
        <button className="btn ghost" disabled={!rows.length} onClick={() => exportActionsCsv(rows, meetings)}>
          Export CSV
        </button>
      </div>

      <div className="stats">
        <button className={`stat ${view === "open" ? "on" : ""}`} onClick={() => setView("open")}>
          <span className="stat-n">{stats.open}</span>
          <span className="stat-l">Open</span>
        </button>
        <button className={`stat ${stats.overdue ? "warn" : ""} ${view === "overdue" ? "on" : ""}`} onClick={() => setView("overdue")}>
          <span className="stat-n">{stats.overdue}</span>
          <span className="stat-l">Overdue</span>
        </button>
        <button className={`stat ${view === "week" ? "on" : ""}`} onClick={() => setView("week")}>
          <span className="stat-n">{stats.week}</span>
          <span className="stat-l">Due in 7 days</span>
        </button>
        <div className="stat static">
          <span className="stat-n">{stats.blocked}</span>
          <span className="stat-l">Blocked</span>
        </div>
        <button className={`stat ${view === "done" ? "on" : ""}`} onClick={() => setView("done")}>
          <span className="stat-n">{stats.done}</span>
          <span className="stat-l">Done</span>
        </button>
      </div>

      <div className="row wrap filters">
        <input className="grow" placeholder="Search tasks…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={owner} onChange={(e) => setOwner(e.target.value)}>
          <option value="">All owners</option>
          {owners.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <select value={view} onChange={(e) => setView(e.target.value as View)}>
          <option value="open">Not done</option>
          <option value="overdue">Overdue</option>
          <option value="week">Due in 7 days</option>
          <option value="done">Done</option>
          <option value="all">All</option>
        </select>
      </div>

      {actions.length === 0 ? (
        <div className="empty">No actions yet. Capture a meeting to get started.</div>
      ) : rows.length === 0 ? (
        <div className="empty">Nothing matches these filters.</div>
      ) : (
        <div className="table-wrap">
          <table className="actions">
            <thead>
              <tr>
                <th>Task</th>
                <th>Owner</th>
                <th>Due</th>
                <th>Priority</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const m = meetingById.get(a.meetingId);
                return (
                  <tr key={a.id} className={a.status === "done" ? "done" : isOverdue(a) ? "overdue" : ""}>
                    <td>
                      <textarea
                        rows={1}
                        className="cell-input task-cell"
                        value={a.task}
                        onChange={(e) => onUpdate(a.id, { task: e.target.value })}
                      />
                      {m && (
                        <button className="link small muted" onClick={() => onOpenMeeting(m.id)}>
                          {m.title}
                          {m.date ? ` · ${m.date}` : ""}
                        </button>
                      )}
                      {a.notes && <div className="note small">{a.notes}</div>}
                    </td>
                    <td>
                      <input
                        className="cell-input"
                        placeholder="Unassigned"
                        value={a.owner ?? ""}
                        onChange={(e) => onUpdate(a.id, { owner: e.target.value || null })}
                      />
                    </td>
                    <td>
                      <input
                        type="date"
                        className="cell-input"
                        value={a.dueDate ?? ""}
                        onChange={(e) => onUpdate(a.id, { dueDate: e.target.value || null })}
                      />
                    </td>
                    <td>
                      <select
                        className={`cell-input pri-${a.priority}`}
                        value={a.priority}
                        onChange={(e) => onUpdate(a.id, { priority: e.target.value as Priority })}
                      >
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </td>
                    <td>
                      <select
                        className={`cell-input status s-${a.status}`}
                        value={a.status}
                        onChange={(e) => onUpdate(a.id, { status: e.target.value as ActionStatus })}
                      >
                        <option value="open">Open</option>
                        <option value="in_progress">In progress</option>
                        <option value="blocked">Blocked</option>
                        <option value="done">Done</option>
                      </select>
                    </td>
                    <td>
                      <button
                        className="icon-btn"
                        title="Delete"
                        onClick={() => confirm("Delete this action item?") && onDelete(a.id)}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
