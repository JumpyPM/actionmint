// A pretend Outlook account for the demo. Nothing here contacts Microsoft.
import type { AccountInfo } from "@azure/msal-browser";
import type { OutlookEmail, OutlookEvent } from "../lib/outlook";
import { DEMO_TODAY_NOTES } from "./data";

export const DEMO_ACCOUNT = {
  homeAccountId: "demo",
  environment: "demo",
  tenantId: "demo",
  username: "alex.morgan@harborpine.example",
  localAccountId: "demo",
  name: "Alex Morgan (demo)",
} as AccountInfo;

const at = (daysAgo: number, hour: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

export function demoEvents(): OutlookEvent[] {
  return [
    {
      id: "ev1",
      subject: "Riverside move – weekly sync",
      start: at(0, 10),
      organizer: "Alex Morgan",
      attendees: ["James Okafor", "Lena Fischer", "Raj Patel", "Maria Santos"],
      body: DEMO_TODAY_NOTES,
      isOnline: true,
    },
    {
      id: "ev2",
      subject: "IT cutover planning",
      start: at(2, 14),
      organizer: "James Okafor",
      attendees: ["Alex Morgan", "Lena Fischer"],
      body: "Agenda: cutover runbook, rollback plan, who is on site Saturday.\nJames: runbook draft ready. Lena: building access from 7am Saturday.",
      isOnline: true,
    },
    {
      id: "ev3",
      subject: "Kitchen contractor walkthrough",
      start: at(5, 10),
      organizer: "Lena Fischer",
      attendees: ["Alex Morgan", "Maria Santos"],
      body: "Walkthrough of the kitchen fit-out. Contractor to send a revised schedule.",
      isOnline: false,
    },
  ];
}

export function demoEmails(query: string): OutlookEmail[] {
  const all: OutlookEmail[] = [
    {
      id: "em1",
      subject: "RE: Fibre install date – Riverside",
      from: "Account Manager, Metro Fibre",
      received: at(1, 9),
      body: "Hi James,\n\nConfirming the fibre installation at Riverside for next Thursday, 8am–12pm. Our engineer will need access to the comms room.\n\nRegards,\nMetro Fibre",
    },
    {
      id: "em2",
      subject: "Revised kitchen schedule",
      from: "Site Manager, BrightBuild Interiors",
      received: at(2, 15),
      body: "Hi Lena,\n\nAttached is the revised schedule. We now expect completion three days before your move weekend, assuming the worktops arrive on time.\n\nThanks",
    },
  ];
  const q = query.toLowerCase().trim();
  return q ? all.filter((e) => `${e.subject} ${e.body} ${e.from}`.toLowerCase().includes(q)) : all;
}
