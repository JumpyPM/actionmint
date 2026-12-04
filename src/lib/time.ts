import type { CalendarItem } from "./outlook";
import { ReviewEvent } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");
/** Local calendar date (YYYY-MM-DD) of an ISO time. */
export const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function dayRange(from: string, to: string): string[] {
  const days: string[] = [];
  const d = new Date(from + "T00:00:00");
  const end = new Date(to + "T00:00:00");
  while (d <= end && days.length < 62) {
    days.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    d.setDate(d.getDate() + 1);
  }
  return days;
}

/** Calendar entries that take up time: not all-day, not marked free, under 12 hours. */
export function toReviewEvents(items: CalendarItem[], startRef = 0): ReviewEvent[] {
  return items
    .filter((e) => !e.isAllDay && e.showAs !== "free" && e.minutes > 0 && e.minutes <= 720 && e.response !== "declined")
    .map((e, i) => ({
      ref: startRef + i,
      subject: e.subject,
      start: e.start,
      minutes: e.minutes,
      category: e.outlookCategories.join(", "),
      attendees: e.attendeeCount,
      organizer: e.organizer,
      isOrganizer: e.isOrganizer,
      recurring: e.recurring,
      hasAgenda: e.hasAgenda,
      tentative: e.showAs === "tentative" || e.response === "tentativelyAccepted",
    }));
}

const hours = (min: number) => Math.round((min / 60) * 10) / 10;
/** A meeting involves other people; a block with only the organizer is personal time. */
export const isMeeting = (e: ReviewEvent) => e.attendees > 0;

export function byCategory(events: ReviewEvent[], order: string[]): { category: string; minutes: number; hours: number }[] {
  const sums = new Map<string, number>();
  events.forEach((e) => sums.set(e.category || "Other", (sums.get(e.category || "Other") ?? 0) + e.minutes));
  const known = [...order, "Other"];
  return [...sums.entries()]
    .map(([category, minutes]) => ({ category, minutes, hours: hours(minutes) }))
    .sort((a, b) => b.minutes - a.minutes || known.indexOf(a.category) - known.indexOf(b.category));
}

export function byDay(events: ReviewEvent[], days: string[]): { day: string; minutes: number }[] {
  return days.map((day) => ({ day, minutes: events.filter((e) => localDay(e.start) === day).reduce((n, e) => n + e.minutes, 0) }));
}

/** Meetings that start within 5 minutes of the previous one ending, on the same day. */
export function backToBacks(events: ReviewEvent[]): number {
  const meetings = events.filter(isMeeting).sort((a, b) => a.start.localeCompare(b.start));
  let n = 0;
  for (let i = 1; i < meetings.length; i++) {
    const prevEnd = Date.parse(meetings[i - 1].start) + meetings[i - 1].minutes * 60000;
    const gap = Date.parse(meetings[i].start) - prevEnd;
    if (localDay(meetings[i].start) === localDay(meetings[i - 1].start) && gap >= 0 && gap <= 5 * 60000) n++;
  }
  return n;
}

export function weekStats(events: ReviewEvent[], days: string[], order: string[]) {
  const meetings = events.filter(isMeeting);
  const perDay = byDay(events, days);
  const busiest = [...perDay].sort((a, b) => b.minutes - a.minutes)[0];
  return {
    booked_hours: hours(events.reduce((n, e) => n + e.minutes, 0)),
    meeting_hours: hours(meetings.reduce((n, e) => n + e.minutes, 0)),
    meetings: meetings.length,
    hours_by_category: Object.fromEntries(byCategory(events, order).map((c) => [c.category, c.hours])),
    hours_by_day: Object.fromEntries(perDay.map((d) => [d.day, hours(d.minutes)])),
    busiest_day: busiest ? `${busiest.day} (${hours(busiest.minutes)}h)` : "",
    back_to_back_meetings: backToBacks(events),
    recurring_meeting_hours: hours(meetings.filter((e) => e.recurring).reduce((n, e) => n + e.minutes, 0)),
    meetings_without_agenda: meetings.filter((e) => !e.hasAgenda).length,
    large_meetings_as_attendee: meetings.filter((e) => e.attendees >= 8 && !e.isOrganizer).length,
    meetings_i_organised: meetings.filter((e) => e.isOrganizer).length,
  };
}

export { hours as toHours };
