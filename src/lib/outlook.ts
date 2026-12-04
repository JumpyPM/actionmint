// Outlook / Microsoft 365 integration through Microsoft Graph, signed in with MSAL in the browser.
// Each deployment needs its own Entra ID (Azure AD) app registration of type "Single-page application";
// see README.md. No data passes through any server other than Microsoft's and Anthropic's.
import type { AccountInfo, PublicClientApplication } from "@azure/msal-browser";

// MSAL is loaded on demand so people who never connect Outlook do not download it.
const msal = () => import("@azure/msal-browser");
import { Settings } from "./types";
import { BUILT_IN_MS_CLIENT_ID } from "../config";
import { demoDelay, isDemo } from "./mode";
import { DEMO_ACCOUNT, demoEmails, demoEvents } from "../demo/outlook";
import { demoCalendar } from "../demo/calendar";

/** The app ID to use: the one entered in Settings, else the one built into this deployment. */
export function msClientId(settings: Settings): string {
  if (isDemo()) return "demo";
  return settings.msClientId || BUILT_IN_MS_CLIENT_ID;
}

// Permissions are requested step by step, only when a feature needs them (incremental consent):
// signing in asks only for the profile and calendar; mail is asked for the first time you search email,
// draft creation the first time you save a draft, and sending only the first time you confirm sending
// check-in emails. Nothing is ever sent without that confirmation.
const SIGN_IN_SCOPES = ["User.Read", "Calendars.Read"];
const CALENDAR_SCOPES = ["Calendars.Read"];
const MAIL_READ_SCOPES = ["Mail.Read"];
const DRAFT_SCOPES = ["Mail.ReadWrite"];
const SEND_SCOPES = ["Mail.Send"]; // only for check-in emails, only after the person confirms sending
const GRAPH = "https://graph.microsoft.com/v1.0";

let pca: PublicClientApplication | null = null;
let pcaKey = "";

export function redirectUri(): string {
  return window.location.origin + window.location.pathname;
}

async function app(settings: Settings): Promise<PublicClientApplication> {
  if (!msClientId(settings)) throw new Error("Add your Microsoft app (client) ID in Settings to use Outlook.");
  const key = `${msClientId(settings)}|${settings.msAuthority}`;
  if (!pca || pcaKey !== key) {
    const { PublicClientApplication } = await msal();
    pca = new PublicClientApplication({
      auth: {
        clientId: msClientId(settings),
        authority: settings.msAuthority || "https://login.microsoftonline.com/common",
        redirectUri: redirectUri(),
      },
      cache: { cacheLocation: "localStorage" },
    });
    await pca.initialize();
    await pca.handleRedirectPromise().catch(() => null);
    pcaKey = key;
  }
  return pca;
}

const DEMO_SIGNED_IN = "actionmint:demo:outlook";

export async function currentAccount(settings: Settings): Promise<AccountInfo | null> {
  if (isDemo()) return sessionStorage.getItem(DEMO_SIGNED_IN) ? DEMO_ACCOUNT : null;
  if (!msClientId(settings)) return null;
  const a = await app(settings);
  return a.getActiveAccount() ?? a.getAllAccounts()[0] ?? null;
}

export async function signIn(settings: Settings): Promise<AccountInfo> {
  if (isDemo()) {
    await demoDelay(700);
    sessionStorage.setItem(DEMO_SIGNED_IN, "1");
    return DEMO_ACCOUNT;
  }
  const a = await app(settings);
  const res = await a.loginPopup({ scopes: SIGN_IN_SCOPES, prompt: "select_account" });
  a.setActiveAccount(res.account);
  return res.account;
}

export async function signOut(settings: Settings): Promise<void> {
  if (isDemo()) {
    sessionStorage.removeItem(DEMO_SIGNED_IN);
    return;
  }
  const a = await app(settings);
  const account = await currentAccount(settings);
  // Forget the account in this browser only; no pop-up, and the person stays signed in to Microsoft elsewhere.
  if (account) await a.clearCache({ account });
  a.setActiveAccount(null);
}

async function token(settings: Settings, scopes: string[]): Promise<string> {
  const a = await app(settings);
  const account = await currentAccount(settings);
  if (!account) throw new Error("Sign in to Outlook first.");
  try {
    return (await a.acquireTokenSilent({ scopes, account })).accessToken;
  } catch (e) {
    const { InteractionRequiredAuthError } = await msal();
    if (e instanceof InteractionRequiredAuthError) {
      // First use of a feature that needs a new permission: Microsoft asks the person to approve it.
      return (await a.acquireTokenPopup({ scopes, account })).accessToken;
    }
    throw e;
  }
}

async function graph<T>(settings: Settings, scopes: string[], path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(GRAPH + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${await token(settings, scopes)}`,
      "Content-Type": "application/json",
      Prefer: 'outlook.body-content-type="text"',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? msg;
    } catch {
      /* ignore */
    }
    throw new Error(`Microsoft Graph ${res.status}: ${msg}`);
  }
  // Some calls (such as sending mail, 202 Accepted) return no body.
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export interface OutlookEvent {
  id: string;
  subject: string;
  start: string; // ISO
  organizer: string;
  attendees: string[];
  body: string;
  isOnline: boolean;
}

export interface OutlookEmail {
  id: string;
  subject: string;
  from: string;
  received: string;
  body: string;
}

interface GraphEvent {
  id: string;
  subject: string | null;
  start: { dateTime: string };
  organizer?: { emailAddress?: { name?: string } };
  attendees?: { emailAddress?: { name?: string; address?: string } }[];
  body?: { content?: string };
  isOnlineMeeting?: boolean;
}

export async function listRecentEvents(settings: Settings, daysBack = 14): Promise<OutlookEvent[]> {
  if (isDemo()) {
    await demoDelay(600);
    return demoEvents();
  }
  const end = new Date();
  end.setDate(end.getDate() + 1);
  const start = new Date();
  start.setDate(start.getDate() - daysBack);
  const qs = new URLSearchParams({
    startDateTime: start.toISOString(),
    endDateTime: end.toISOString(),
    $select: "id,subject,start,organizer,attendees,body,isOnlineMeeting",
    $orderby: "start/dateTime desc",
    $top: "100",
  });
  const data = await graph<{ value: GraphEvent[] }>(settings, CALENDAR_SCOPES, `/me/calendarView?${qs}`, {
    headers: { Prefer: 'outlook.body-content-type="text", outlook.timezone="UTC"' },
  });
  return data.value.map((e) => ({
    id: e.id,
    subject: e.subject ?? "(no subject)",
    start: e.start.dateTime.endsWith("Z") ? e.start.dateTime : e.start.dateTime + "Z",
    organizer: e.organizer?.emailAddress?.name ?? "",
    attendees: (e.attendees ?? []).map((a) => a.emailAddress?.name || a.emailAddress?.address || "").filter(Boolean),
    body: (e.body?.content ?? "").trim(),
    isOnline: !!e.isOnlineMeeting,
  }));
}

export interface CalendarItem {
  id: string;
  subject: string;
  start: string; // ISO, UTC
  end: string; // ISO, UTC
  minutes: number;
  isAllDay: boolean;
  showAs: string; // free, tentative, busy, oof, workingElsewhere
  outlookCategories: string[];
  organizer: string;
  isOrganizer: boolean;
  attendeeCount: number;
  recurring: boolean;
  response: string; // accepted, tentativelyAccepted, notResponded, organizer…
  isOnline: boolean;
  hasAgenda: boolean; // the invite has text beyond the Teams join details
}

interface GraphCalendarEvent {
  id: string;
  subject: string | null;
  start: { dateTime: string };
  end: { dateTime: string };
  isAllDay?: boolean;
  isCancelled?: boolean;
  showAs?: string;
  categories?: string[];
  organizer?: { emailAddress?: { name?: string } };
  isOrganizer?: boolean;
  attendees?: unknown[];
  type?: string;
  responseStatus?: { response?: string };
  isOnlineMeeting?: boolean;
  bodyPreview?: string;
}

const utc = (s: string) => (s.endsWith("Z") ? s : s + "Z");

/** True when an invite's text has more than the standard online-meeting join details. */
function looksLikeAgenda(preview: string): boolean {
  const text = preview
    .split(/\r?\n/)
    .filter((l) => !/microsoft teams|join (the )?meeting|join on|meeting id|passcode|dial[- ]in|zoom|_{5,}|https?:\/\/|need help|learn more|meeting options/i.test(l))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > 30;
}

/**
 * Calendar entries between two dates, for the time review. Only scheduling details are read
 * (subject, times, organizer, attendee count, categories); invite text is used locally to tell
 * whether there's an agenda and is not stored or sent anywhere.
 */
export async function listCalendar(settings: Settings, from: Date, to: Date): Promise<CalendarItem[]> {
  if (isDemo()) {
    await demoDelay(800);
    return demoCalendar(from, to);
  }
  const qs = new URLSearchParams({
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    $select:
      "id,subject,start,end,isAllDay,isCancelled,showAs,categories,organizer,isOrganizer,attendees,type,responseStatus,isOnlineMeeting,bodyPreview",
    $orderby: "start/dateTime",
    $top: "250",
  });
  const items: GraphCalendarEvent[] = [];
  let path: string | null = `/me/calendarView?${qs}`;
  for (let page = 0; path && page < 8; page++) {
    const data: { value: GraphCalendarEvent[]; "@odata.nextLink"?: string } = await graph(settings, CALENDAR_SCOPES, path, {
      headers: { Prefer: 'outlook.timezone="UTC"' },
    });
    items.push(...data.value);
    const next = data["@odata.nextLink"];
    path = next ? next.replace(GRAPH, "") : null;
  }
  return items
    .filter((e) => !e.isCancelled)
    .map((e) => {
      const start = utc(e.start.dateTime);
      const end = utc(e.end.dateTime);
      return {
        id: e.id,
        subject: e.subject ?? "(no subject)",
        start,
        end,
        minutes: Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 60000)),
        isAllDay: !!e.isAllDay,
        showAs: e.showAs ?? "busy",
        outlookCategories: e.categories ?? [],
        organizer: e.organizer?.emailAddress?.name ?? "",
        isOrganizer: !!e.isOrganizer,
        attendeeCount: e.attendees?.length ?? 0,
        recurring: e.type === "occurrence" || e.type === "exception",
        response: e.responseStatus?.response ?? "",
        isOnline: !!e.isOnlineMeeting,
        hasAgenda: looksLikeAgenda(e.bodyPreview ?? ""),
      };
    });
}

interface GraphMessage {
  id: string;
  subject: string | null;
  from?: { emailAddress?: { name?: string; address?: string } };
  receivedDateTime: string;
  body?: { content?: string };
}

export async function searchEmails(settings: Settings, query: string): Promise<OutlookEmail[]> {
  if (isDemo()) {
    await demoDelay(600);
    return demoEmails(query);
  }
  const qs = new URLSearchParams({
    $select: "id,subject,from,receivedDateTime,body",
    $top: "25",
  });
  if (query.trim()) qs.set("$search", `"${query.replace(/"/g, "")}"`);
  else qs.set("$orderby", "receivedDateTime desc");
  const data = await graph<{ value: GraphMessage[] }>(settings, MAIL_READ_SCOPES, `/me/messages?${qs}`);
  return data.value.map((m) => ({
    id: m.id,
    subject: m.subject ?? "(no subject)",
    from: m.from?.emailAddress?.name || m.from?.emailAddress?.address || "",
    received: m.receivedDateTime,
    body: (m.body?.content ?? "").trim(),
  }));
}

/** Creates a draft in the signed-in user's Drafts folder. Nothing is sent. */
export async function createDraft(
  settings: Settings,
  subject: string,
  body: string,
  to: string[],
): Promise<string | null> {
  if (isDemo()) {
    await demoDelay(700); // demo: nothing is created
    return null;
  }
  const msg = await graph<{ webLink?: string }>(settings, DRAFT_SCOPES, "/me/messages", {
    method: "POST",
    body: JSON.stringify({
      subject,
      body: { contentType: "Text", content: body },
      toRecipients: to.filter((t) => t.includes("@")).map((address) => ({ emailAddress: { address } })),
    }),
  });
  return msg.webLink ?? null;
}

/** Sends one email from the signed-in account (it also appears in Sent Items). Only called after the person confirms. */
export async function sendEmail(settings: Settings, subject: string, body: string, to: string[]): Promise<void> {
  if (isDemo()) {
    await demoDelay(700); // demo: nothing is sent
    return;
  }
  const recipients = to.filter((t) => t.includes("@"));
  if (!recipients.length) throw new Error("No valid email address to send to.");
  await graph<void>(settings, SEND_SCOPES, "/me/sendMail", {
    method: "POST",
    body: JSON.stringify({
      message: {
        subject,
        body: { contentType: "Text", content: body },
        toRecipients: recipients.map((address) => ({ emailAddress: { address } })),
      },
      saveToSentItems: true,
    }),
  });
}
