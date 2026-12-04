import { useMemo, useState } from "react";
import { formatDate } from "../lib/dates";
import { dayFromToday, DeliverablePlan, duration, planFor, schedule } from "../lib/plan";
import { uid } from "../lib/storage";
import { ActionItem, Deliverable, DELIVERABLE_STATUS_LABEL, DeliverableStatus, TeamMember } from "../lib/types";

interface Props {
  deliverables: Deliverable[];
  actions: ActionItem[];
  team: TeamMember[];
  onSave: (d: Deliverable) => void;
  onDelete: (id: string) => void;
  onAddAction: (deliverableId: string) => void;
  onOpenAction: (id: string) => void;
}

type Verdict = { key: "done" | "late" | "tight" | "ok" | "none"; icon: string; label: string };

export function verdict(p: DeliverablePlan): Verdict {
  if (p.d.status === "done") return { key: "done", icon: "✓", label: "Delivered" };
  if (p.forecast == null) return { key: "none", icon: "–", label: p.own.length ? "All actions done" : "No actions yet" };
  if (p.lateBy == null) return { key: "ok", icon: "→", label: `Forecast ${formatDate(dayFromToday(p.forecast))}` };
  if (p.lateBy > 0) return { key: "late", icon: "✕", label: `Late by ${p.lateBy} day${p.lateBy === 1 ? "" : "s"}` };
  if (p.lateBy >= -2) return { key: "tight", icon: "▲", label: p.lateBy === 0 ? "On time, no room to slip" : `On time, ${-p.lateBy} day${p.lateBy === -1 ? "" : "s"} to spare` };
  return { key: "ok", icon: "✓", label: `On track, ${-p.lateBy} days to spare` };
}

export function DeliverablesPanel({ deliverables, actions, team, onSave, onDelete, onAddAction, onOpenAction }: Props) {
  const sched = useMemo(() => schedule(actions), [actions]);
  const plans = useMemo(
    () => deliverables.map((d) => planFor(d, actions, sched)).sort((a, b) => (a.d.dueDate ?? "9999").localeCompare(b.d.dueDate ?? "9999")),
    [deliverables, actions, sched],
  );
  const [openId, setOpenId] = useState<string | null>(() => plans.find((p) => (p.lateBy ?? -99) > 0)?.d.id ?? plans[0]?.d.id ?? null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const unlinked = actions.filter((a) => a.status !== "done" && !a.deliverableId).length;

  return (
    <div>
      <div className="row between deliv-top">
        <p className="muted small">
          Link actions to a deliverable, say what each one waits on and how many days it takes. The forecast and the
          <strong> critical path</strong> (the chain of actions that sets the finish date) update as you go.
          {unlinked > 0 && ` ${unlinked} open action${unlinked === 1 ? " isn't" : "s aren't"} linked to a deliverable yet.`}
        </p>
        <button className="btn primary" onClick={() => setAdding(true)}>
          + Add deliverable
        </button>
      </div>

      {adding && (
        <DeliverableForm
          team={team}
          onCancel={() => setAdding(false)}
          onSave={(d) => {
            onSave(d);
            setAdding(false);
            setOpenId(d.id);
          }}
        />
      )}

      {plans.length === 0 && !adding && (
        <div className="empty">No deliverables yet. Add one, then link actions to it from the action list or from here.</div>
      )}

      <div className="deliv-list">
        {plans.map((p) => {
          const v = verdict(p);
          const open = openId === p.d.id;
          return (
            <article key={p.d.id} className={`deliv v-${v.key} ${open ? "is-open" : ""}`}>
              <button className="deliv-head" aria-expanded={open} onClick={() => setOpenId(open ? null : p.d.id)}>
                <span className="deliv-icon" aria-hidden>
                  ◆
                </span>
                <span className="deliv-main">
                  <strong>{p.d.title}</strong>
                  <span className="sub">
                    {p.d.owner ?? "No owner"} · due {formatDate(p.d.dueDate)} · {p.doneCount}/{p.own.length} actions done
                  </span>
                  <span className="deliv-progress" aria-hidden>
                    <span style={{ width: `${p.own.length ? (p.doneCount / p.own.length) * 100 : 0}%` }} />
                  </span>
                </span>
                <span className={`verdict v-${v.key}`}>
                  <span aria-hidden>{v.icon}</span> {v.label}
                </span>
                <span className="chevron" aria-hidden>
                  {open ? "▴" : "▾"}
                </span>
              </button>

              {open && (
                <div className="deliv-body">
                  {editing === p.d.id ? (
                    <DeliverableForm
                      team={team}
                      initial={p.d}
                      onCancel={() => setEditing(null)}
                      onSave={(d) => {
                        onSave(d);
                        setEditing(null);
                      }}
                    />
                  ) : (
                    p.d.description && <p className="muted">{p.d.description}</p>
                  )}

                  {p.forecast != null && (
                    <div className="forecast-line">
                      <span>
                        Forecast finish <strong>{formatDate(dayFromToday(p.forecast))}</strong>
                        {p.dueIn != null && (
                          <>
                            {" "}
                            · due <strong>{formatDate(p.d.dueDate)}</strong>
                          </>
                        )}
                      </span>
                    </div>
                  )}

                  {p.path.length > 0 && (
                    <div className="crit-path" aria-label="Critical path">
                      <span className="crit-label">Critical path</span>
                      {p.path.map((a, i) => (
                        <span key={a.id} className="crit-step">
                          {i > 0 && (
                            <span className="crit-arrow" aria-hidden>
                              →
                            </span>
                          )}
                          <button className="crit-chip" onClick={() => onOpenAction(a.id)} title={`${a.owner ?? "Unassigned"} · ${duration(a)} day${duration(a) === 1 ? "" : "s"}`}>
                            {a.task}
                            <span className="crit-days">{duration(a)}d</span>
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  {p.lateBy != null && p.lateBy > 0 && p.path.length > 0 && (
                    <p className="callout warn-callout small">
                      To finish on time, take {p.lateBy} day{p.lateBy === 1 ? "" : "s"} out of the critical path: shorten one of these actions, run them in
                      parallel, or move the due date. Actions off the path won't change the finish date.
                    </p>
                  )}

                  {p.rows.length > 0 ? <Timeline plan={p} onOpenAction={onOpenAction} /> : <p className="muted small">No actions linked yet.</p>}

                  <div className="row wrap deliv-actions">
                    <button className="btn small" onClick={() => onAddAction(p.d.id)}>
                      + Add action
                    </button>
                    <label className="field inline">
                      <span className="sr-only">Status</span>
                      <select value={p.d.status} onChange={(e) => onSave({ ...p.d, status: e.target.value as DeliverableStatus, updatedAt: new Date().toISOString() })}>
                        {(Object.keys(DELIVERABLE_STATUS_LABEL) as DeliverableStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {DELIVERABLE_STATUS_LABEL[s]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="grow" />
                    <button className="link" onClick={() => setEditing(p.d.id)}>
                      Edit
                    </button>
                    <button
                      className="link danger"
                      onClick={() => confirm(`Delete "${p.d.title}"? Its actions are kept, just unlinked.`) && onDelete(p.d.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function DeliverableForm({ team, initial, onSave, onCancel }: { team: TeamMember[]; initial?: Deliverable; onSave: (d: Deliverable) => void; onCancel: () => void }) {
  const [d, setD] = useState<Deliverable>(
    () =>
      initial ?? {
        id: uid(),
        title: "",
        description: "",
        owner: null,
        dueDate: null,
        status: "not_started",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
  );
  return (
    <form
      className="card deliv-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (d.title.trim()) onSave({ ...d, title: d.title.trim(), updatedAt: new Date().toISOString() });
      }}
    >
      <label className="field">
        <span>Deliverable</span>
        <input autoFocus value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} placeholder="e.g. Network and IT ready for cutover" />
      </label>
      <label className="field">
        <span>What “done” means (optional)</span>
        <input value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
      </label>
      <div className="field-row">
        <label className="field">
          <span>Owner</span>
          <input list="team-names" value={d.owner ?? ""} onChange={(e) => setD({ ...d, owner: e.target.value || null })} />
        </label>
        <label className="field">
          <span>Due date</span>
          <input type="date" value={d.dueDate ?? ""} onChange={(e) => setD({ ...d, dueDate: e.target.value || null })} />
        </label>
      </div>
      <datalist id="team-names">
        {team.map((m) => (
          <option key={m.id} value={m.name} />
        ))}
      </datalist>
      <div className="row end">
        <button type="button" className="btn quiet" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={!d.title.trim()}>
          {initial ? "Save" : "Add deliverable"}
        </button>
      </div>
    </form>
  );
}

// ---------- Timeline (a small Gantt chart) ----------

const ROW = 30;
const LABEL_W = 270;
const W = 980;
const TOP = 30;

function Timeline({ plan, onOpenAction }: { plan: DeliverablePlan; onOpenAction: (id: string) => void }) {
  const rows = plan.rows.filter((r) => !r.done);
  const doneRows = plan.rows.filter((r) => r.done);
  const last = Math.max(plan.forecast ?? 0, plan.dueIn ?? 0, ...rows.map((r) => r.finish)) + 1;
  const span = Math.max(7, last);
  const px = (W - LABEL_W - 16) / span;
  const x = (day: number) => LABEL_W + day * px;
  const H = TOP + rows.length * ROW + 10;
  const rowOf = new Map(rows.map((r, i) => [r.a.id, i]));
  const y = (i: number) => TOP + i * ROW + ROW / 2;
  const ticks: number[] = [];
  const step = span > 60 ? 14 : 7;
  for (let d = 0; d <= span; d += step) ticks.push(d);
  const cut = (s: string, n = 34) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

  return (
    <div className="timeline">
      {rows.length > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Timeline: ${rows.length} open actions. Critical path: ${plan.path.map((a) => a.task).join(", then ")}.`}>
          <defs>
            <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L8 4 L0 8 z" className="arrow-head" />
            </marker>
            <marker id="arrow-crit" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0 0 L8 4 L0 8 z" className="arrow-head crit" />
            </marker>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={TOP - 6} y2={H} className="tl-grid" />
              <text x={x(t) + 3} y={TOP - 12} className="tl-tick">
                {t === 0 ? "Today" : formatDate(dayFromToday(t)).replace(/^\w+, /, "")}
              </text>
            </g>
          ))}
          {plan.dueIn != null && plan.dueIn >= 0 && (
            <g>
              <line x1={x(plan.dueIn)} x2={x(plan.dueIn)} y1={TOP - 6} y2={H} className="tl-due" />
              <text x={x(plan.dueIn) - 4} y={H - 4} textAnchor="end" className="tl-due-label">
                Due
              </text>
            </g>
          )}
          {/* dependency arrows */}
          {rows.flatMap((r) =>
            (r.a.dependsOn ?? [])
              .filter((id) => rowOf.has(id))
              .map((id) => {
                const from = rows[rowOf.get(id)!];
                const crit = from.critical && r.critical && from.finish === r.start;
                const x1 = x(from.finish);
                const y1 = y(rowOf.get(id)!);
                const x2 = x(r.start);
                const y2 = y(rowOf.get(r.a.id)!);
                const mx = Math.max(x1 + 6, x2 - 8);
                return (
                  <path
                    key={`${id}-${r.a.id}`}
                    d={`M${x1} ${y1} H${mx} V${y2 + (y2 > y1 ? -8 : 8)} V${y2} H${x2 - 1}`}
                    className={`tl-link ${crit ? "crit" : ""}`}
                    markerEnd={`url(#${crit ? "arrow-crit" : "arrow"})`}
                  />
                );
              }),
          )}
          {rows.map((r, i) => {
            const late = r.a.dueDate && r.lateVsDue > 0;
            return (
              <g key={r.a.id} className="tl-row" onClick={() => onOpenAction(r.a.id)} role="button" tabIndex={0} aria-label={`${r.a.task}, ${r.critical ? "on the critical path" : `${r.slack} days of slack`}`} onKeyDown={(e) => e.key === "Enter" && onOpenAction(r.a.id)}>
                <rect x={0} y={TOP + i * ROW} width={W} height={ROW} className="tl-hit" />
                <text x={4} y={y(i) - 2} className={`tl-label ${r.critical ? "crit" : ""}`}>
                  {cut(r.a.task)}
                </text>
                <text x={4} y={y(i) + 10} className="tl-sub">
                  {r.a.owner ?? "Unassigned"} · {duration(r.a)}d{r.critical ? " · critical" : r.slack > 0 ? ` · ${r.slack}d slack` : ""}
                  {late ? ` · ${r.lateVsDue}d late` : ""}
                </text>
                <rect x={x(r.start)} y={y(i) - 8} width={Math.max(4, (r.finish - r.start) * px - 2)} height={16} rx={4} className={`tl-bar ${r.critical ? "crit" : ""} ${r.a.status === "blocked" ? "blocked" : ""}`} />
                {r.slack > 0 && <line x1={x(r.finish) + 2} x2={x(r.finish) + r.slack * px} y1={y(i)} y2={y(i)} className="tl-slack" />}
              </g>
            );
          })}
        </svg>
      )}
      <div className="tl-legend">
        <span>
          <i className="sw crit" /> Critical path
        </span>
        <span>
          <i className="sw" /> Has slack (dotted = how much)
        </span>
        <span>
          <i className="sw due" /> Due date
        </span>
        <span>→ waits on</span>
      </div>
      {doneRows.length > 0 && (
        <p className="muted small">
          Done: {doneRows.map((r) => r.a.task).join(" · ")}
        </p>
      )}
    </div>
  );
}
