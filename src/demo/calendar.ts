// A typical program manager's week, used by the demo instead of a real Outlook calendar.
import type { CalendarItem } from "../lib/outlook";

interface Slot {
  h: number; // start hour (9.5 = 9:30)
  min: number;
  subject: string;
  attendees: number;
  me?: boolean; // I organised it
  recurring?: boolean;
  noAgenda?: boolean;
  organizer?: string;
}

const STANDUP: Slot = { h: 9, min: 30, subject: "Riverside move standup", attendees: 6, me: true, recurring: true };

// Index = day of week (0 Sunday … 6 Saturday)
const WEEK: Slot[][] = [
  [],
  [
    STANDUP,
    { h: 9.5, min: 60, subject: "Vendor review", attendees: 5, noAgenda: true, organizer: "Maria Santos" },
    { h: 10.5, min: 60, subject: "Steering committee prep", attendees: 2, organizer: "Dana Whitfield" },
    { h: 14, min: 120, subject: "Focus: RAID log update", attendees: 0, me: true },
  ],
  [
    STANDUP,
    { h: 10, min: 30, subject: "1:1 James", attendees: 1, me: true, recurring: true },
    { h: 13, min: 90, subject: "Fit-out planning", attendees: 7, organizer: "Lena Fischer" },
    { h: 15, min: 60, subject: "Company all hands", attendees: 220, organizer: "Internal Comms" },
  ],
  [
    STANDUP,
    { h: 10, min: 120, subject: "Kitchen contractor walkthrough", attendees: 5, organizer: "Lena Fischer" },
    { h: 13, min: 60, subject: "Budget review", attendees: 4, organizer: "Maria Santos" },
    { h: 14, min: 60, subject: "IT cutover planning", attendees: 6, noAgenda: true, organizer: "James Okafor" },
    { h: 15, min: 60, subject: "Facilities sync", attendees: 8, recurring: true, noAgenda: true, organizer: "Building Management" },
  ],
  [
    STANDUP,
    { h: 10, min: 30, subject: "1:1 Lena", attendees: 1, me: true, recurring: true },
    { h: 11, min: 180, subject: "Move day dry run", attendees: 12, me: true },
    { h: 15, min: 60, subject: "Training: new expenses tool", attendees: 40, noAgenda: false, organizer: "Finance Systems" },
  ],
  [
    { h: 9, min: 30, subject: "Riverside move standup", attendees: 6, me: true, recurring: true },
    { h: 10, min: 90, subject: "Weekly program sync", attendees: 9, me: true, recurring: true },
    { h: 14, min: 60, subject: "Focus: status report", attendees: 0, me: true },
  ],
  [],
];

export function demoCalendar(from: Date, to: Date): CalendarItem[] {
  const items: CalendarItem[] = [];
  const d = new Date(from);
  d.setHours(0, 0, 0, 0);
  let n = 0;
  while (d <= to) {
    for (const s of WEEK[d.getDay()]) {
      const start = new Date(d);
      start.setHours(Math.floor(s.h), (s.h % 1) * 60, 0, 0);
      const end = new Date(start.getTime() + s.min * 60000);
      items.push({
        id: `cal${n++}`,
        subject: s.subject,
        start: start.toISOString(),
        end: end.toISOString(),
        minutes: s.min,
        isAllDay: false,
        showAs: "busy",
        outlookCategories: [],
        organizer: s.me ? "Alex Morgan" : (s.organizer ?? ""),
        isOrganizer: !!s.me,
        attendeeCount: s.attendees,
        recurring: !!s.recurring,
        response: s.me ? "organizer" : "accepted",
        isOnline: true,
        hasAgenda: !s.noAgenda,
      });
    }
    d.setDate(d.getDate() + 1);
  }
  return items;
}

/** The demo's own sorting of calendar entries into the starter categories. */
export function demoCategory(subject: string, attendees: number): string {
  if (attendees === 0 || /^focus/i.test(subject)) return "Focus time";
  if (/^1:1/i.test(subject)) return "My team";
  if (/steering|budget|sponsor/i.test(subject)) return "Stakeholders & leadership";
  if (/vendor|contractor|facilities/i.test(subject)) return "Cross-team & vendors";
  if (/all hands|training/i.test(subject)) return "Admin & internal";
  return "Program delivery";
}
