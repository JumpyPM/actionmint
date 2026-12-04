import { isDemo } from "../lib/mode";
import { useEffect, useState } from "react";
import { draftFollowUp } from "../lib/claude";
import { createDraft, currentAccount } from "../lib/outlook";
import { ActionItem, Meeting, Settings } from "../lib/types";

interface Props {
  settings: Settings;
  meeting: Meeting;
  actions: ActionItem[];
  onClose: () => void;
}

export function FollowUpDialog({ settings, meeting, actions, onClose }: Props) {
  const [tone, setTone] = useState("Friendly and concise");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [outlookReady, setOutlookReady] = useState(false);

  useEffect(() => {
    currentAccount(settings)
      .then((a) => setOutlookReady(!!a))
      .catch(() => setOutlookReady(false));
  }, [settings]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const generate = async () => {
    setError("");
    setMsg("");
    setBusy(true);
    try {
      const r = await draftFollowUp(settings, meeting, actions, tone);
      setSubject(r.subject);
      setBody(r.body);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const recipients = to
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Follow-up email" onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <h2>Follow-up email</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="row wrap">
          <select value={tone} onChange={(e) => setTone(e.target.value)}>
            <option>Friendly and concise</option>
            <option>Formal, for executives</option>
            <option>Very short, bullet points only</option>
            <option>Firm — emphasise owners and deadlines</option>
          </select>
          <button className="btn primary" disabled={busy || !settings.apiKey} onClick={generate}>
            {busy ? "Writing…" : body ? "Regenerate" : "Generate draft"}
          </button>
        </div>
        <label className="field">
          <span>To (emails, comma-separated)</span>
          <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="team@example.com, …" />
        </label>
        <label className="field">
          <span>Subject</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </label>
        <label className="field">
          <span>Body</span>
          <textarea rows={14} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <div className="row wrap">
          <button
            className="btn"
            disabled={!body}
            onClick={async () => {
              await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
              setMsg("Copied to clipboard.");
            }}
          >
            Copy
          </button>
          <a
            className={`btn ${body ? "" : "disabled"}`}
            href={`mailto:${recipients.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`}
          >
            Open in mail app
          </a>
          {outlookReady && (
            <button
              className="btn"
              disabled={!body || busy}
              onClick={async () => {
                setError("");
                try {
                  const link = await createDraft(settings, subject, body, recipients);
                  setMsg(isDemo() ? "Demo: in real use, this saves a draft to your Outlook Drafts folder." : "Draft saved to your Outlook Drafts folder (not sent).");
                  if (link) window.open(link, "_blank", "noopener");
                } catch (e) {
                  setError(e instanceof Error ? e.message : String(e));
                }
              }}
            >
              Save as Outlook draft
            </button>
          )}
        </div>
        {msg && <div className="callout ok">{msg}</div>}
        {error && <div className="callout error">{error}</div>}
      </div>
    </div>
  );
}
