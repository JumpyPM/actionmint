import { isDemo } from "../lib/mode";
import { useEffect, useState } from "react";
import { CheckIns, prepareCheckIns } from "../lib/claude";
import { daysFromToday, dueLabel } from "../lib/dates";
import { createDraft, currentAccount, msClientId, sendEmail, signIn } from "../lib/outlook";
import { uid } from "../lib/storage";
import { ActionItem, findMember, Meeting, RaiddEntry, Settings } from "../lib/types";

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  actions: ActionItem[];
  meetings: Meeting[];
  raidd: RaiddEntry[];
  onUpdateAction: (id: string, patch: Partial<ActionItem>) => void;
  goSettings: () => void;
}

interface Draft {
  key: string;
  kind: "owner" | "unblock";
  name: string;
  why?: string;
  to: string;
  subject: string;
  body: string;
  include: boolean;
  actionIds: string[];
  state: "idle" | "working" | "sent" | "drafted" | "error";
  error?: string;
}

export function CheckInsPanel({ settings, setSettings, actions, meetings, raidd, onUpdateAction, goSettings }: Props) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CheckIns | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [sending, setSending] = useState(false);

  const open = actions.filter((a) => a.status !== "done");
  const needsAttention = open.filter(
    (a) => a.status === "blocked" || (a.dueDate && daysFromToday(a.dueDate) <= 7),
  ).length;
  const owners = [...new Set(open.map((a) => a.owner).filter((o): o is string => !!o))];
  const missingEmails = owners.filter((o) => !findMember(settings.teamMembers, o)?.email);

  useEffect(() => {
    if (!msClientId(settings)) return;
    currentAccount(settings)
      .then((a) => setSignedIn(!!a))
      .catch(() => setSignedIn(false));
  }, [settings]);

  const prepare = async () => {
    setError("");
    setBusy(true);
    setProgress(0);
    try {
      const r = await prepareCheckIns(settings, actions, meetings, raidd, setProgress);
      setResult(r);
      const valid = new Set(open.map((a) => a.id));
      setDrafts([
        ...r.owner_emails.map((e) => ({
          key: uid(),
          kind: "owner" as const,
          name: e.owner,
          to: findMember(settings.teamMembers, e.owner)?.email ?? "",
          subject: e.subject,
          body: e.body,
          include: true,
          actionIds: e.action_ids.filter((id) => valid.has(id)),
          state: "idle" as const,
        })),
        ...r.unblock_emails
          .filter((e) => valid.has(e.action_id))
          .map((e) => ({
            key: uid(),
            kind: "unblock" as const,
            name: e.recipient,
            why: e.why_them,
            to: findMember(settings.teamMembers, e.recipient)?.email ?? "",
            subject: e.subject,
            body: e.body,
            include: true,
            actionIds: [e.action_id],
            state: "idle" as const,
          })),
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const patch = (key: string, p: Partial<Draft>) => setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, ...p } : d)));

  /** Remembers an email typed here in the team directory, so it is filled in next time. */
  const rememberEmail = (name: string, email: string) => {
    if (!email.includes("@")) return;
    const member = findMember(settings.teamMembers, name);
    if (member?.email === email) return;
    const teamMembers = member
      ? settings.teamMembers.map((m) => (m.id === member.id ? { ...m, email } : m))
      : [...settings.teamMembers, { id: uid(), name, email, role: "" }];
    setSettings({ ...settings, teamMembers });
  };

  const markNudged = (d: Draft) => {
    const now = new Date().toISOString();
    d.actionIds.forEach((id) => onUpdateAction(id, { lastNudgedAt: now }));
  };

  const selected = drafts.filter((d) => d.include && d.state !== "sent" && d.state !== "drafted");
  const sendable = selected.filter((d) => d.to.includes("@"));

  const runAll = async (mode: "send" | "draft") => {
    if (!sendable.length) return;
    if (mode === "send") {
      const names = sendable.map((d) => d.name).join(", ");
      if (!confirm(`${isDemo() ? "Demo: nothing is really sent.\n\n" : ""}Send ${sendable.length} email${sendable.length === 1 ? "" : "s"} now from your Outlook account?\n\nTo: ${names}`)) return;
    }
    setSending(true);
    for (const d of sendable) {
      patch(d.key, { state: "working", error: undefined });
      try {
        if (mode === "send") await sendEmail(settings, d.subject, d.body, [d.to]);
        else await createDraft(settings, d.subject, d.body, [d.to]);
        rememberEmail(d.name, d.to);
        markNudged(d);
        patch(d.key, { state: mode === "send" ? "sent" : "drafted" });
      } catch (e) {
        patch(d.key, { state: "error", error: e instanceof Error ? e.message : String(e) });
      }
    }
    setSending(false);
  };

  const actionById = new Map(actions.map((a) => [a.id, a]));

  return (
    <section className="page narrow">
      <header className="page-head">
        <div>
          <h1>Check-ins</h1>
          <p className="lede">
            Claude reviews your open actions, flags what's at risk, and drafts one check-in per person. Nothing is sent
            until you say so.
          </p>
        </div>
      </header>

      {!result && (
        <div className="card checkin-start">
          <p>
            <strong>{open.length}</strong> open action{open.length === 1 ? "" : "s"} across <strong>{owners.length}</strong>{" "}
            {owners.length === 1 ? "person" : "people"}. {needsAttention} due within a week, overdue or blocked.
          </p>
          {missingEmails.length > 0 && (
            <p className="muted small">
              No email yet for {missingEmails.join(", ")}. You can type them in on the drafts, or add them under{" "}
              <button className="link" onClick={goSettings}>
                Settings → Team
              </button>
              .
            </p>
          )}
          <div>
            <button className="btn primary" disabled={busy || !open.length || !settings.apiKey} onClick={prepare}>
              {busy ? "Preparing…" : "Prepare check-ins"}
            </button>
          </div>
          {busy && (
            <p className="hint-line">
              {progress ? `Claude is writing… ${progress.toLocaleString()} characters so far` : "Claude is reviewing your actions…"}
            </p>
          )}
          {!settings.apiKey && (
            <p className="hint-line text-warn">
              Add your API key in{" "}
              <button className="link" onClick={goSettings}>
                Settings
              </button>{" "}
              first.
            </p>
          )}
        </div>
      )}

      {error && <div className="callout error">{error}</div>}

      {result && (
        <>
          <p className="summary">{result.overview}</p>

          {result.at_risk.length > 0 && (
            <section className="block">
              <h2>
                Needs attention <span className="muted">{result.at_risk.length}</span>
              </h2>
              <ul className="simple-list">
                {result.at_risk.map((r) => {
                  const a = actionById.get(r.action_id);
                  if (!a) return null;
                  return (
                    <li key={r.action_id}>
                      <span className={`dot sev-${r.level}`} title={`${r.level} risk`} />
                      {a.task}
                      <span className="sub">
                        {a.owner ?? "Unassigned"} · {dueLabel(a.dueDate)} · {r.reason}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section className="block">
            <h2>
              Draft emails <span className="muted">{drafts.length}</span>
            </h2>
            {drafts.length === 0 && <p className="muted">Nothing needs a check-in right now.</p>}
            <div className="email-list">
              {drafts.map((d) => (
                <article key={d.key} className={`email-card ${d.include ? "" : "is-skipped"}`}>
                  <div className="email-head">
                    <label className="check">
                      <input
                        type="checkbox"
                        className="check"
                        checked={d.include}
                        disabled={d.state === "sent" || d.state === "drafted"}
                        onChange={(e) => patch(d.key, { include: e.target.checked })}
                      />
                      <strong>{d.name}</strong>
                      <span className="tag">{d.kind === "owner" ? "Check-in" : "Unblock request"}</span>
                    </label>
                    <span className={`email-state s-${d.state}`}>
                      {d.state === "sent" && (isDemo() ? "Sent (demo: nothing really sent)" : "Sent")}
                      {d.state === "drafted" && (isDemo() ? "Saved to Drafts (demo)" : "Saved to Drafts")}
                      {d.state === "working" && "Working…"}
                    </span>
                  </div>
                  {d.why && <p className="muted small">{d.why}</p>}
                  <div className="field-row">
                    <label className="field">
                      <span>To</span>
                      <input
                        type="email"
                        placeholder={`${d.name.split(" ")[0].toLowerCase()}@company.com`}
                        value={d.to}
                        onChange={(e) => patch(d.key, { to: e.target.value.trim() })}
                        onBlur={(e) => rememberEmail(d.name, e.target.value.trim())}
                      />
                    </label>
                    <label className="field">
                      <span>Subject</span>
                      <input value={d.subject} onChange={(e) => patch(d.key, { subject: e.target.value })} />
                    </label>
                  </div>
                  <label className="field">
                    <span>Message</span>
                    <textarea
                      rows={Math.min(16, Math.max(6, d.body.split("\n").length + 1))}
                      value={d.body}
                      onChange={(e) => patch(d.key, { body: e.target.value })}
                    />
                  </label>
                  <div className="email-foot">
                    <button className="link" onClick={() => navigator.clipboard.writeText(`Subject: ${d.subject}\n\n${d.body}`)}>
                      Copy
                    </button>
                    <a
                      className="link"
                      href={`mailto:${d.to}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`}
                      onClick={() => {
                        rememberEmail(d.name, d.to);
                        markNudged(d);
                      }}
                    >
                      Open in mail app
                    </a>
                    {d.state === "error" && <span className="text-danger small">{d.error}</span>}
                  </div>
                </article>
              ))}
            </div>
          </section>

          {drafts.length > 0 && (
            <div className="send-bar">
              <span className="muted small">
                {selected.length} selected
                {selected.length > sendable.length && ` · ${selected.length - sendable.length} missing an email address`}
              </span>
              <div className="row wrap">
                <button className="btn quiet" disabled={busy || sending} onClick={prepare}>
                  Regenerate
                </button>
                {!msClientId(settings) ? null : !signedIn ? (
                  <button
                    className="btn"
                    onClick={async () => {
                      try {
                        await signIn(settings);
                        setSignedIn(true);
                      } catch (e) {
                        setError(e instanceof Error ? e.message : String(e));
                      }
                    }}
                  >
                    Sign in to Outlook to send
                  </button>
                ) : (
                  <>
                    <button className="btn" disabled={!sendable.length || sending} onClick={() => runAll("draft")}>
                      Save {sendable.length} as drafts
                    </button>
                    <button className="btn primary" disabled={!sendable.length || sending} onClick={() => runAll("send")}>
                      {sending ? "Working…" : `Send ${sendable.length} now`}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
