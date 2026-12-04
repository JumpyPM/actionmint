// Dependencies and the critical path. Days are counted from today (0 = today), in calendar days.
// An open action can start once everything it waits on has finished, and takes its estimate in days.
import { daysFromToday } from "./dates";
import { ActionItem, Deliverable } from "./types";

export interface Scheduled {
  a: ActionItem;
  start: number; // earliest start, days from today
  finish: number; // earliest finish
  slack: number; // days it can slip without moving the deliverable's forecast
  critical: boolean;
  done: boolean;
  lateVsDue: number; // forecast finish minus the action's own due date (positive = late)
}

export interface DeliverablePlan {
  d: Deliverable;
  own: ActionItem[];
  rows: Scheduled[]; // the deliverable's actions plus anything they wait on, in start order
  forecast: number | null; // days from today when the last open action finishes; null when nothing is open
  dueIn: number | null;
  lateBy: number | null; // forecast minus due (positive = late)
  path: ActionItem[]; // the critical path, first to last
  doneCount: number;
}

export const duration = (a: ActionItem) => Math.max(1, Math.round(a.durationDays ?? 1));
const isDone = (a: ActionItem) => a.status === "done";

/** Earliest start and finish for every action (dependencies first). Cycles are broken, never followed. */
export function schedule(actions: ActionItem[]): Map<string, { start: number; finish: number }> {
  const byId = new Map(actions.map((a) => [a.id, a]));
  const out = new Map<string, { start: number; finish: number }>();
  const visiting = new Set<string>();
  const visit = (a: ActionItem): { start: number; finish: number } => {
    const known = out.get(a.id);
    if (known) return known;
    if (isDone(a)) {
      const f = a.completedAt ? Math.min(0, daysFromToday(a.completedAt.slice(0, 10))) : 0;
      const r = { start: f - duration(a), finish: f };
      out.set(a.id, r);
      return r;
    }
    visiting.add(a.id);
    let start = 0;
    for (const id of a.dependsOn ?? []) {
      const dep = byId.get(id);
      if (!dep || visiting.has(id)) continue;
      start = Math.max(start, visit(dep).finish);
    }
    visiting.delete(a.id);
    const r = { start, finish: start + duration(a) };
    out.set(a.id, r);
    return r;
  };
  actions.forEach(visit);
  return out;
}

/** Would making `actionId` wait on `depId` create a loop? */
export function wouldLoop(actions: ActionItem[], actionId: string, depId: string): boolean {
  if (actionId === depId) return true;
  const byId = new Map(actions.map((a) => [a.id, a]));
  const seen = new Set<string>();
  const stack = [depId];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === actionId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(byId.get(id)?.dependsOn ?? []));
  }
  return false;
}

/** The open actions this one is still waiting on. */
export function waitingOn(a: ActionItem, actions: ActionItem[]): ActionItem[] {
  const byId = new Map(actions.map((x) => [x.id, x]));
  return (a.dependsOn ?? []).map((id) => byId.get(id)).filter((x): x is ActionItem => !!x && !isDone(x));
}

export function planFor(d: Deliverable, actions: ActionItem[], sched = schedule(actions)): DeliverablePlan {
  const byId = new Map(actions.map((a) => [a.id, a]));
  const own = actions.filter((a) => a.deliverableId === d.id);
  // Everything the deliverable's actions wait on, directly or indirectly
  const scope = new Map<string, ActionItem>();
  const add = (a: ActionItem) => {
    if (scope.has(a.id)) return;
    scope.set(a.id, a);
    (a.dependsOn ?? []).forEach((id) => byId.get(id) && add(byId.get(id)!));
  };
  own.forEach(add);
  const inScope = [...scope.values()];
  const openOwn = own.filter((a) => !isDone(a));
  const forecast = openOwn.length ? Math.max(...openOwn.map((a) => sched.get(a.id)!.finish)) : null;

  // Backward pass: the latest each action can finish without moving the forecast
  const successors = new Map<string, ActionItem[]>();
  for (const a of inScope) for (const id of a.dependsOn ?? []) if (scope.has(id)) successors.set(id, [...(successors.get(id) ?? []), a]);
  const latest = new Map<string, number>();
  const visiting = new Set<string>();
  const lateFinish = (a: ActionItem): number => {
    const known = latest.get(a.id);
    if (known != null) return known;
    visiting.add(a.id);
    let lf = forecast ?? 0;
    for (const s of successors.get(a.id) ?? []) if (!visiting.has(s.id) && !isDone(s)) lf = Math.min(lf, lateFinish(s) - duration(s));
    visiting.delete(a.id);
    latest.set(a.id, lf);
    return lf;
  };

  const rows: Scheduled[] = inScope
    .map((a) => {
      const t = sched.get(a.id)!;
      const done = isDone(a);
      const slack = done || forecast == null ? 0 : lateFinish(a) - t.finish;
      return {
        a,
        start: t.start,
        finish: t.finish,
        slack,
        critical: !done && forecast != null && slack <= 0,
        done,
        lateVsDue: a.dueDate ? t.finish - daysFromToday(a.dueDate) : 0,
      };
    })
    .sort((x, y) => Number(y.done) - Number(x.done) || x.start - y.start || x.finish - y.finish);

  // Walk back from the last-finishing action along the dependencies that set each start date.
  const path: ActionItem[] = [];
  let cur = openOwn.find((a) => sched.get(a.id)!.finish === forecast);
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    path.unshift(cur);
    const s = sched.get(cur.id)!.start;
    if (s <= 0) break;
    cur = (cur.dependsOn ?? []).map((id) => byId.get(id)).find((x) => x && !isDone(x) && sched.get(x.id)!.finish === s);
  }

  const dueIn = d.dueDate ? daysFromToday(d.dueDate) : null;
  return {
    d,
    own,
    rows,
    forecast,
    dueIn,
    lateBy: forecast != null && dueIn != null ? forecast - dueIn : null,
    path,
    doneCount: own.filter(isDone).length,
  };
}

/** A date `n` days from today, as YYYY-MM-DD. */
export function dayFromToday(n: number): string {
  const x = new Date();
  x.setHours(12, 0, 0, 0);
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
