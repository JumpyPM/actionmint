import { useEffect, useMemo, useState } from "react";
import { daysFromToday, dueLabel, formatDate } from "../lib/dates";
import { exportActionsCsv } from "../lib/export";
import { duration, waitingOn, wouldLoop } from "../lib/plan";
import { uid } from "../lib/storage";
import { ActionItem, ActionStatus, Deliverable, Meeting, Priority, TeamMember } from "../lib/types";
import { DeliverablesPanel } from "./DeliverablesPanel";

interface Props {
  actions: ActionItem[];
  meetings: Meeting[];
  deliverables: Deliverable[];
  team: TeamMember[];
  onAdd: (a: ActionItem) => void;
  onUpdate: (id: string, patch: Partial<ActionItem>) => void;
  onDelete: (id: string) => void;
  onOpenMeeting: (id: string) => void;
  onSaveDeliverable: (d: Deliverable) => void;
  onDeleteDeliverable: (id: string) => void;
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

export function ActionsPanel(props: Props) {
  const { actions, meetings, deliverables, team, onAdd, onUpdate, onDelete, onOpenMeeting, onSaveDeliverable, onDeleteDeliverable } = props;
  const [mode, setMode] = useState<"list" | "deliverables">("list");
  const [view, setView] = useState<View>("open");
  const [owner, setOwner] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ deliverableId: string | null } | null>(null);
  const [scrollTo, setScrollTo] = useState<string | null>(null);
  const meetingById = useMemo(() => new Map(meetings.map((m) => [m.id, m])), [meetings]);
  const deliverableById = useMemo(() => new Map(deliverables.map((d) => [d.id, d])), [deliverables]);

  useEffect(() => {
    if (!scrollTo) return;
    document.getElementById(`action-${scrollTo}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    setScrollTo(null);
  }, [scrollTo]);

  const openAction = (id: string) => {
    const a = actions.find((x) => x.id === id);
    if (!a) return;
    setMode("list");
    setOwner("");
    setQ("");
    setView(a.status === "done" ? "done" : "open");
    setEditing(id);
    setScrollTo(id);
  };

  const modeSwitch = (
    <div className="segmented" role="radiogroup" aria-label="Show">
      <button role="radio" aria-checked={mode === "list"} className={mode === "list" ? "on" : ""} onClick={() => setMode("list")}>
        Action list
      </button>
      <button role="radio" aria-checked={mode === "deliverables"} className={mode === "deliverables" ? "on" : ""} onClick={() => setMode("deliverables")}>
        Deliverables &amp; critical path
      </button>
    </div>
  );

  const addForm = adding && (
    <NewActionForm
      key={adding.deliverableId ?? "none"}
      actions={actions}
      deliverables={deliverables}
      team={team}
      deliverableId={adding.deliverableId}
      onCancel={() => setAdding(null)}
      onAdd={(a) => {
        onAdd(a);
        setAdding(null);
        if (mode === "list") {
          setView("open");
          setScrollTo(a.id);
        }
      }}
    />
  );

  if (mode === "deliverables")
    return (
      <section className="page">
        <header className="page-head">
          <div>
            <h1>Actions</h1>
          </div>
          {modeSwitch}
        </header>
        {addForm}
        <DeliverablesPanel
          deliverables={deliverables}
          actions={actions}
          team={team}
          onSave={onSaveDeliverable}
          onDelete={onDeleteDeliverable}
          onAddAction={(id) => setAdding({ deliverableId: id })}
          onOpenAction={openAction}
        />
      </section>
    );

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

  const owners = [...new Set(actions.map((a) => a.owner ?? "Unassigned"))].sort((a, b) => a.localeCompare(b));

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
        <div className="row wrap">
          {modeSwitch}
          <button className="btn primary" onClick={() => setAdding({ deliverableId: null })}>
            + Add action
          </button>
        </div>
      </header>
      {addForm}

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
          <button className="btn quiet small" disabled={!rows.length} onClick={() => exportActionsCsv(rows, meetings)}>
            Export CSV
          </button>
        </div>
      </div>

      {actions.length === 0 ? (
        <div className="empty">No actions yet. Use + Add action, or capture a meeting under Meetings → New meeting.</div>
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
                  all={actions}
                  deliverable={a.deliverableId ? deliverableById.get(a.deliverableId) : undefined}
                  deliverables={deliverables}
                  onOpenAction={openAction}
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
  all,
  deliverable,
  deliverables,
  onOpenAction,
  meeting,
  open,
  onToggle,
  onUpdate,
  onDelete,
  onOpenMeeting,
}: {
  a: ActionItem;
  all: ActionItem[];
  deliverable: Deliverable | undefined;
  deliverables: Deliverable[];
  onOpenAction: (id: string) => void;
  meeting: Meeting | undefined;
  open: boolean;
  onToggle: () => void;
  onUpdate: (p: Partial<ActionItem>) => void;
  onDelete: () => void;
  onOpenMeeting: (id: string) => void;
}) {
  const done = a.status === "done";
  const overdue = isOverdue(a);
  const waits = done ? [] : waitingOn(a, all);
  return (
    <li id={`action-${a.id}`} className={`task ${done ? "is-done" : ""} ${open ? "is-open" : ""}`}>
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
            {deliverable && (
              <span className="tag tag-deliv" title="Deliverable">
                ◆ {deliverable.title}
              </span>
            )}
            {waits.length > 0 && (
              <span className="tag tag-wait" title={`Waiting on: ${waits.map((w) => w.task).join("; ")}`}>
                ⧗ Waiting on {waits.length}
              </span>
            )}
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
          <div className="field-row">
            <label className="field">
              <span>Deliverable</span>
              <select value={a.deliverableId ?? ""} onChange={(e) => onUpdate({ deliverableId: e.target.value || null })}>
                <option value="">None</option>
                {deliverables.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Estimate (days of work)</span>
              <input type="number" min={1} max={365} value={duration(a)} onChange={(e) => onUpdate({ durationDays: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
          </div>
          <DependsOn a={a} all={all} onChange={(dependsOn) => onUpdate({ dependsOn })} onOpenAction={onOpenAction} />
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

/** The actions this one waits on, with a picker that refuses loops. */
function DependsOn({ a, all, onChange, onOpenAction }: { a: ActionItem; all: ActionItem[]; onChange: (ids: string[]) => void; onOpenAction?: (id: string) => void }) {
  const deps = (a.dependsOn ?? []).map((id) => all.find((x) => x.id === id)).filter((x): x is ActionItem => !!x);
  const options = all.filter((x) => x.id !== a.id && !deps.some((d) => d.id === x.id) && !wouldLoop(all, a.id, x.id));
  return (
    <div className="field">
      <span>Waits on</span>
      <div className="dep-list">
        {deps.length === 0 && <span className="muted small">Nothing: it can start any time.</span>}
        {deps.map((d) => (
          <span key={d.id} className={`dep-chip ${d.status === "done" ? "is-done" : ""}`}>
            {d.status === "done" ? "✓ " : ""}
            {onOpenAction ? (
              <button type="button" className="link" onClick={() => onOpenAction(d.id)}>
                {d.task}
              </button>
            ) : (
              d.task
            )}
            <button type="button" className="icon-btn" aria-label={`Stop waiting on ${d.task}`} onClick={() => onChange((a.dependsOn ?? []).filter((x) => x !== d.id))}>
              ✕
            </button>
          </span>
        ))}
        {options.length > 0 && (
          <select
            aria-label="Add an action it waits on"
            value=""
            onChange={(e) => e.target.value && onChange([...(a.dependsOn ?? []), e.target.value])}
          >
            <option value="">+ Waits on…</option>
            {options
              .sort((x, y) => Number(x.status === "done") - Number(y.status === "done") || x.task.localeCompare(y.task))
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.status === "done" ? "✓ " : ""}
                  {x.task.length > 70 ? x.task.slice(0, 69) + "…" : x.task}
                </option>
              ))}
          </select>
        )}
      </div>
    </div>
  );
}

function NewActionForm({
  actions,
  deliverables,
  team,
  deliverableId,
  onAdd,
  onCancel,
}: {
  actions: ActionItem[];
  deliverables: Deliverable[];
  team: TeamMember[];
  deliverableId: string | null;
  onAdd: (a: ActionItem) => void;
  onCancel: () => void;
}) {
  const [a, setA] = useState<ActionItem>(() => {
    const now = new Date().toISOString();
    return {
      id: uid(),
      meetingId: "",
      task: "",
      owner: null,
      dueDate: null,
      priority: "medium",
      status: "open",
      sourceQuote: "",
      notes: "",
      deliverableId,
      dependsOn: [],
      durationDays: 1,
      createdAt: now,
      updatedAt: now,
    };
  });
  const set = (p: Partial<ActionItem>) => setA((x) => ({ ...x, ...p }));
  return (
    <form
      className="card new-action"
      onSubmit={(e) => {
        e.preventDefault();
        if (a.task.trim()) onAdd({ ...a, task: a.task.trim() });
      }}
    >
      <h2>New action</h2>
      <label className="field">
        <span>Task</span>
        <input autoFocus value={a.task} onChange={(e) => set({ task: e.target.value })} placeholder="Start with a verb, e.g. Book the deep clean of the old office" />
      </label>
      <div className="field-row">
        <label className="field">
          <span>Owner</span>
          <input list="team-names-actions" value={a.owner ?? ""} placeholder="Unassigned" onChange={(e) => set({ owner: e.target.value || null })} />
        </label>
        <label className="field">
          <span>Due</span>
          <input type="date" value={a.dueDate ?? ""} onChange={(e) => set({ dueDate: e.target.value || null })} />
        </label>
        <label className="field">
          <span>Priority</span>
          <select value={a.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>Deliverable</span>
          <select value={a.deliverableId ?? ""} onChange={(e) => set({ deliverableId: e.target.value || null })}>
            <option value="">None</option>
            {deliverables.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Estimate (days of work)</span>
          <input type="number" min={1} max={365} value={duration(a)} onChange={(e) => set({ durationDays: Math.max(1, Number(e.target.value) || 1) })} />
        </label>
      </div>
      <DependsOn a={a} all={[...actions, a]} onChange={(dependsOn) => set({ dependsOn })} />
      <datalist id="team-names-actions">
        {team.map((m) => (
          <option key={m.id} value={m.name} />
        ))}
      </datalist>
      <div className="row end">
        <button type="button" className="btn quiet" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={!a.task.trim()}>
          Add action
        </button>
      </div>
    </form>
  );
}
