import { today } from "./storage";

const DAY = 86_400_000;

function parse(iso: string): Date {
  return new Date(iso + "T00:00:00");
}

/** "Wed 9 Dec", with the year added when it is not the current year. */
export function formatDate(iso: string | null): string {
  if (!iso) return "";
  const d = parse(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/** Whole days from today to the date (negative when in the past). */
export function daysFromToday(iso: string): number {
  return Math.round((parse(iso).getTime() - parse(today()).getTime()) / DAY);
}

/** "Due today", "Due tomorrow", "Due in 5 days", "2 days overdue". */
export function dueLabel(iso: string | null): string {
  if (!iso) return "No due date";
  const n = daysFromToday(iso);
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  if (n > 1 && n <= 14) return `Due in ${n} days`;
  if (n > 14) return `Due ${formatDate(iso)}`;
  return n === -1 ? "1 day overdue" : `${-n} days overdue`;
}
