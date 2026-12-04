import { useEffect, useState } from "react";
import type { AccountInfo } from "@azure/msal-browser";
import {
  currentAccount,
  msClientId,
  listRecentEvents,
  OutlookEmail,
  OutlookEvent,
  searchEmails,
  signIn,
  signOut,
} from "../lib/outlook";
import { Settings } from "../lib/types";

export interface PickedSource {
  kind: "outlook-event" | "outlook-email" | "file";
  title: string;
  date: string | null;
  attendees: string[];
  body: string;
}

interface Props {
  settings: Settings;
  goSettings: () => void;
  onPick: (p: PickedSource) => void;
}

export function OutlookPicker({ settings, goSettings, onPick }: Props) {
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [mode, setMode] = useState<"events" | "email">("events");
  const [events, setEvents] = useState<OutlookEvent[] | null>(null);
  const [emails, setEmails] = useState<OutlookEmail[] | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    currentAccount(settings).then(setAccount).catch(() => setAccount(null));
  }, [settings]);

  const guard = async (fn: () => Promise<void>) => {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (account && mode === "events" && events === null) void guard(async () => setEvents(await listRecentEvents(settings)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, mode]);

  if (!msClientId(settings)) {
    return (
      <div className="callout">
        To connect Outlook / Microsoft 365, add a Microsoft app (client) ID in{" "}
        <button className="link" onClick={goSettings}>
          Settings
        </button>
        . The README explains the 3-minute setup. You can always paste text instead.
      </div>
    );
  }

  if (!account) {
    return (
      <div className="card center">
        <p>Sign in with your Microsoft account to see your recent meetings.</p>
        <p className="muted small">
          This only asks to read your calendar. Email access is requested separately, if and when you search your mail.
          Check your organisation's policy before connecting a work account.
        </p>
        <button className="btn primary" disabled={busy} onClick={() => guard(async () => setAccount(await signIn(settings)))}>
          Sign in to Outlook
        </button>
        {error && <div className="callout error">{error}</div>}
      </div>
    );
  }

  return (
    <div className="card">
      <div className="row between">
        <div className="segmented small">
          <button className={mode === "events" ? "on" : ""} onClick={() => setMode("events")}>
            Recent meetings
          </button>
          <button className={mode === "email" ? "on" : ""} onClick={() => setMode("email")}>
            Email threads
          </button>
        </div>
        <span className="muted small">
          {account.username} ·{" "}
          <button className="link" onClick={() => guard(async () => (await signOut(settings), setAccount(null)))}>
            sign out
          </button>
        </span>
      </div>

      {mode === "events" && (
        <>
          <p className="muted small">
            Last 14 days. Picks up the invite description, agenda and any notes pasted into the event body.
          </p>
          {busy && !events && <p className="muted">Loading calendar…</p>}
          <ul className="pick-list">
            {events?.map((e) => (
              <li key={e.id}>
                <button
                  onClick={() =>
                    onPick({
                      kind: "outlook-event",
                      title: e.subject,
                      date: e.start.slice(0, 10),
                      attendees: e.attendees,
                      body: `Meeting: ${e.subject}\nOrganizer: ${e.organizer}\nAttendees: ${e.attendees.join(", ")}\n\n${e.body || "(no description — paste your notes below this line)"}\n\n`,
                    })
                  }
                >
                  <strong>{e.subject}</strong>
                  <span className="muted small">
                    {new Date(e.start).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                    {e.attendees.length} attendees{e.isOnline ? " · online" : ""}
                  </span>
                  {e.body && <span className="preview">{e.body.slice(0, 140)}</span>}
                </button>
              </li>
            ))}
            {events?.length === 0 && <li className="muted">No meetings in the last 14 days.</li>}
          </ul>
        </>
      )}

      {mode === "email" && (
        <>
          <p className="muted small">
            The first search asks Microsoft for permission to read your mail. Only the email you pick is sent to Claude.
          </p>
          <form
            className="row"
            onSubmit={(ev) => {
              ev.preventDefault();
              void guard(async () => setEmails(await searchEmails(settings, query)));
            }}
          >
            <input
              className="grow"
              placeholder="Search mail, e.g. “meeting notes” or a project name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="btn" disabled={busy}>
              Search
            </button>
          </form>
          <ul className="pick-list">
            {emails?.map((m) => (
              <li key={m.id}>
                <button
                  onClick={() =>
                    onPick({
                      kind: "outlook-email",
                      title: m.subject,
                      date: m.received.slice(0, 10),
                      attendees: [],
                      body: `Email: ${m.subject}\nFrom: ${m.from}\nReceived: ${m.received}\n\n${m.body}`,
                    })
                  }
                >
                  <strong>{m.subject}</strong>
                  <span className="muted small">
                    {m.from} · {new Date(m.received).toLocaleDateString()}
                  </span>
                  <span className="preview">{m.body.slice(0, 140)}</span>
                </button>
              </li>
            ))}
            {emails?.length === 0 && <li className="muted">No matching emails.</li>}
          </ul>
        </>
      )}
      {error && <div className="callout error">{error}</div>}
    </div>
  );
}
