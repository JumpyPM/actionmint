import { isDemo } from "../lib/mode";
import { useEffect, useState } from "react";
import { prepareReport } from "../lib/claude";
import { formatDate } from "../lib/dates";
import { exportReportMarkdown, REPORT_SECTIONS, reportSubject, reportText } from "../lib/export";
import { createDraft, currentAccount, msClientId, signIn } from "../lib/outlook";
import { today, uid } from "../lib/storage";
import {
  ActionItem,
  DEFAULT_RAG_RULES,
  findMember,
  HEALTH_LABEL,
  Meeting,
  Rag,
  RAG_LABEL,
  RAG_TO_HEALTH,
  RaiddEntry,
  ReportBody,
  Settings,
  StatusReport,
  TimeReview,
} from "../lib/types";
import { TimeReviewPanel } from "./TimeReviewPanel";

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  meetings: Meeting[];
  actions: ActionItem[];
  raidd: RaiddEntry[];
  reports: StatusReport[];
  onSave: (r: StatusReport) => void;
  onDelete: (id: string) => void;
  timeReviews: TimeReview[];
  onSaveTime: (r: TimeReview) => void;
  onDeleteTime: (id: string) => void;
  goSettings: () => void;
}

const AUDIENCES = ["Leadership", "Sponsor", "Steering committee", "Project team", "Client"];

function daysBefore(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function RagPill({ rag, big }: { rag: Rag; big?: boolean }) {
  return <span className={`rag rag-${rag} ${big ? "rag-big" : ""}`}>{RAG_LABEL[rag]}</span>;
}

export function ReportsPanel({
  settings,
  setSettings,
  meetings,
  actions,
  raidd,
  reports,
  onSave,
  onDelete,
  timeReviews,
  onSaveTime,
  onDeleteTime,
  goSettings,
}: Props) {
  const [mode, setMode] = useState<"status" | "time">("status");
  const sorted = [...reports].sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.createdAt.localeCompare(a.createdAt));
  const [from, setFrom] = useState(() => daysBefore(today(), 6));
  const [to, setTo] = useState(today);
  const [audience, setAudience] = useState(() => sorted[0]?.audience ?? "Leadership");
  const [extraNotes, setExtraNotes] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const generate = async () => {
    setError("");
    setBusy(true);
    setProgress(0);
    try {
      const previous = sorted.find((r) => r.periodEnd < to);
      const body = await prepareReport(
        settings,
        { periodStart: from, periodEnd: to, audience, extraNotes },
        { meetings, actions, raidd, previous },
        setProgress,
      );
      const now = new Date().toISOString();
      const report: StatusReport = { id: uid(), periodStart: from, periodEnd: to, audience, extraNotes, body, createdAt: now, updatedAt: now };
      onSave(report);
      setOpenId(report.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const opened = sorted.find((r) => r.id === openId);
  if (opened) {
    const idx = sorted.indexOf(opened);
    return (
      <ReportView
        report={opened}
        previous={sorted[idx + 1]}
        settings={settings}
        setSettings={setSettings}
        onSave={onSave}
        onBack={() => setOpenId(null)}
        onDelete={() => {
          if (confirm("Delete this report?")) {
            onDelete(opened.id);
            setOpenId(null);
          }
        }}
        onRegenerate={() => {
          setFrom(opened.periodStart);
          setTo(opened.periodEnd);
          setAudience(opened.audience);
          setExtraNotes(opened.extraNotes);
          setOpenId(null);
        }}
      />
    );
  }

  const header = (
    <>
      <header className="page-head">
        <div>
          <h1>Reports</h1>
          <p className="lede">
            {mode === "status"
              ? "Claude drafts your weekly status from this period's meetings, actions and RAIDD log, rated Red / Amber / Green by your own rules. You edit it before it goes anywhere."
              : "See where your week went, by your own categories, with suggestions for next week."}
          </p>
        </div>
      </header>
      <div className="segmented">
        <button className={mode === "status" ? "on" : ""} onClick={() => setMode("status")}>
          Status report
        </button>
        <button className={mode === "time" ? "on" : ""} onClick={() => setMode("time")}>
          Calendar review
        </button>
      </div>
    </>
  );

  if (mode === "time")
    return (
      <TimeReviewPanel
        settings={settings}
        setSettings={setSettings}
        reviews={timeReviews}
        onSave={onSaveTime}
        onDelete={onDeleteTime}
        goSettings={goSettings}
        header={header}
      />
    );

  const rulesCustom = settings.ragRules.trim() && settings.ragRules.trim() !== DEFAULT_RAG_RULES.trim();

  return (
    <section className="page narrow">
      {header}

      <div className="card report-new">
        <div className="field-row">
          <label className="field">
            <span>From</span>
            <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            <span>To</span>
            <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </label>
          <label className="field">
            <span>For</span>
            <input list="audiences" value={audience} onChange={(e) => setAudience(e.target.value)} />
            <datalist id="audiences">
              {AUDIENCES.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </label>
        </div>
        <label className="field">
          <span>Anything the records don't show (optional)</span>
          <textarea
            rows={3}
            value={extraNotes}
            placeholder="Budget, staffing changes, wins, context from conversations… e.g. “Budget 4% under plan. New analyst starts Monday.”"
            onChange={(e) => setExtraNotes(e.target.value)}
          />
        </label>

        <div className="rules">
          <button className="link" onClick={() => setShowRules((s) => !s)} aria-expanded={showRules}>
            {showRules ? "Hide" : "Show"} your RAG rules
          </button>
          <span className="muted small">{rulesCustom ? " · your own rules" : " · using the starter rules: make them yours"}</span>
          {showRules && (
            <div className="rules-edit">
              <p className="muted small">
                Write how your organisation decides Red, Amber and Green, and which areas to rate. Plain sentences are
                fine. Claude applies these exactly and explains which rule set each status.
              </p>
              <textarea
                rows={21}
                value={settings.ragRules}
                onChange={(e) => setSettings({ ...settings, ragRules: e.target.value })}
                aria-label="RAG rules"
              />
              {rulesCustom && (
                <button
                  className="link small"
                  onClick={() => confirm("Replace your rules with the starter rules?") && setSettings({ ...settings, ragRules: DEFAULT_RAG_RULES })}
                >
                  Reset to starter rules
                </button>
              )}
            </div>
          )}
        </div>

        <div>
          <button className="btn primary" disabled={busy || !settings.apiKey || !from || !to} onClick={generate}>
            {busy ? "Writing…" : "Write status report"}
          </button>
        </div>
        {busy && (
          <p className="hint-line">
            {progress ? `Claude is writing… ${progress.toLocaleString()} characters so far` : "Claude is reviewing the period…"}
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

      {error && <div className="callout error">{error}</div>}

      <section className="block">
        <h2>
          Past reports <span className="muted">{sorted.length}</span>
        </h2>
        {sorted.length === 0 && <p className="muted">Your reports will be kept here, so you can see the trend week to week.</p>}
        <ul className="report-list">
          {sorted.map((r) => (
            <li key={r.id}>
              <button className="report-row" onClick={() => setOpenId(r.id)}>
                <RagPill rag={r.body.overall.rag} />
                <span className="report-row-main">
                  <span className="task-title">{r.body.headline}</span>
                  <span className="task-meta">
                    <span>
                      {formatDate(r.periodStart)} to {formatDate(r.periodEnd)}
                    </span>
                    <span>For {r.audience}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

function ReportView({
  report,
  previous,
  settings,
  setSettings,
  onSave,
  onBack,
  onDelete,
  onRegenerate,
}: {
  report: StatusReport;
  previous: StatusReport | undefined;
  settings: Settings;
  setSettings: (s: Settings) => void;
  onSave: (r: StatusReport) => void;
  onBack: () => void;
  onDelete: () => void;
  onRegenerate: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [to, setTo] = useState(() => {
    const sponsor = findMember(settings.teamMembers, settings.sponsor.split(",")[0]);
    return sponsor?.email ?? "";
  });
  const [signedIn, setSignedIn] = useState(false);
  const [draftState, setDraftState] = useState<"" | "working" | "done">("");
  const [error, setError] = useState("");
  const b = report.body;
  const set = (p: Partial<ReportBody>) => onSave({ ...report, body: { ...b, ...p }, updatedAt: new Date().toISOString() });

  useEffect(() => {
    if (!msClientId(settings)) return;
    currentAccount(settings)
      .then((a) => setSignedIn(!!a))
      .catch(() => setSignedIn(false));
  }, [settings]);

  const subject = reportSubject(report, settings);
  const text = reportText(report, settings);
  const health = RAG_TO_HEALTH[b.overall.rag];
  const recipients = to
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter((x) => x.includes("@"));

  const saveDraft = async () => {
    setError("");
    setDraftState("working");
    try {
      await createDraft(settings, subject, text, recipients);
      setDraftState("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setDraftState("");
    }
  };

  return (
    <section className="page narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow">
            <button className="link" onClick={onBack}>
              ← Status reports
            </button>
          </p>
          <h1>
            {formatDate(report.periodStart)} to {formatDate(report.periodEnd)}
          </h1>
          <p className="lede">For {report.audience}</p>
        </div>
        <div className="row">
          <button className={editing ? "btn primary" : "btn"} onClick={() => setEditing((e) => !e)}>
            {editing ? "Done editing" : "Edit"}
          </button>
        </div>
      </header>

      <div className={`report-hero rag-edge-${b.overall.rag}`}>
        <div className="report-hero-top">
          {editing ? (
            <RagSelect value={b.overall.rag} onChange={(rag) => set({ overall: { ...b.overall, rag } })} />
          ) : (
            <RagPill rag={b.overall.rag} big />
          )}
          {previous && (
            <span className="muted small">
              {previous.body.overall.rag === b.overall.rag ? "Unchanged from" : "Was"} {RAG_LABEL[previous.body.overall.rag]} on{" "}
              {formatDate(previous.periodEnd)}
            </span>
          )}
        </div>
        {editing ? (
          <>
            <input className="title-input" value={b.headline} onChange={(e) => set({ headline: e.target.value })} aria-label="Headline" />
            <textarea rows={2} value={b.overall.rationale} onChange={(e) => set({ overall: { ...b.overall, rationale: e.target.value } })} aria-label="Why" />
          </>
        ) : (
          <>
            <p className="report-headline">{b.headline}</p>
            <p className="muted small">{b.overall.rationale}</p>
          </>
        )}
      </div>

      {settings.health !== health && (
        <div className="callout">
          Your program banner says <strong>{settings.health ? HEALTH_LABEL[settings.health] : "no status"}</strong>.{" "}
          <button
            className="link"
            onClick={() => setSettings({ ...settings, health, healthNote: b.headline, healthUpdatedAt: today() })}
          >
            Set it to {HEALTH_LABEL[health as Exclude<Settings["health"], "">]}
          </button>
        </div>
      )}

      {b.data_gaps.length > 0 && (
        <div className="callout warn">
          <strong>Claude couldn't check these from your records</strong>
          <ul>
            {b.data_gaps.map((g, i) => (
              <li key={i}>{g}</li>
            ))}
          </ul>
          <span className="small">
            Not included in the email. To cover them,{" "}
            <button className="link" onClick={onRegenerate}>
              add notes and write it again
            </button>
            .
          </span>
        </div>
      )}

      {b.dimensions.length > 0 && (
        <table className="rag-table">
          <tbody>
            {b.dimensions.map((d, i) => (
              <tr key={i}>
                <th>{d.name}</th>
                <td>
                  {editing ? (
                    <RagSelect
                      value={d.rag}
                      onChange={(rag) => set({ dimensions: b.dimensions.map((x, j) => (j === i ? { ...x, rag } : x)) })}
                    />
                  ) : (
                    <RagPill rag={d.rag} />
                  )}
                </td>
                <td>
                  {editing ? (
                    <input
                      value={d.rationale}
                      onChange={(e) =>
                        set({ dimensions: b.dimensions.map((x, j) => (j === i ? { ...x, rationale: e.target.value } : x)) })
                      }
                    />
                  ) : (
                    d.rationale
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <section className="block">
        {editing ? (
          <textarea rows={5} value={b.summary} onChange={(e) => set({ summary: e.target.value })} aria-label="Summary" />
        ) : (
          <p className="summary">{b.summary}</p>
        )}
      </section>

      {REPORT_SECTIONS.map(({ key, title }) =>
        editing ? (
          <section key={key} className="block">
            <h2>{title}</h2>
            <textarea
              rows={Math.max(3, b[key].length + 1)}
              value={b[key].join("\n")}
              placeholder="One item per line"
              onChange={(e) => set({ [key]: e.target.value.split("\n") })}
              onBlur={(e) => set({ [key]: e.target.value.split("\n").map((x) => x.trim()).filter(Boolean) })}
            />
          </section>
        ) : b[key].length ? (
          <section key={key} className="block">
            <h2>{title}</h2>
            <ul className="simple-list bullets">
              {b[key].map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </section>
        ) : null,
      )}

      <section className="block share">
        <h2>Share it</h2>
        <div className="field-row">
          <label className="field grow">
            <span>To (optional)</span>
            <input value={to} placeholder="name@company.com, another@company.com" onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <div className="row wrap">
          <button
            className="btn"
            onClick={async () => {
              await navigator.clipboard.writeText(`Subject: ${subject}\n\n${text}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
          <a className="btn" href={`mailto:${recipients.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}>
            Open in mail app
          </a>
          <button className="btn" onClick={() => exportReportMarkdown(report, settings)}>
            Download
          </button>
          {msClientId(settings) &&
            (signedIn ? (
              <button className="btn primary" disabled={draftState !== ""} onClick={saveDraft}>
                {draftState === "done" ? (isDemo() ? "Saved to Drafts (demo)" : "Saved to Outlook Drafts") : draftState === "working" ? "Saving…" : "Save as Outlook draft"}
              </button>
            ) : (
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
                Sign in to Outlook
              </button>
            ))}
        </div>
        {error && <div className="callout error">{error}</div>}
      </section>

      <div className="page-foot">
        <button className="link" onClick={onRegenerate}>
          Write it again
        </button>
        <button className="link danger" onClick={onDelete}>
          Delete report
        </button>
      </div>
    </section>
  );
}

function RagSelect({ value, onChange }: { value: Rag; onChange: (r: Rag) => void }) {
  return (
    <select className={`rag-select rag-${value}`} value={value} onChange={(e) => onChange(e.target.value as Rag)} aria-label="Status">
      <option value="green">Green</option>
      <option value="amber">Amber</option>
      <option value="red">Red</option>
    </select>
  );
}
