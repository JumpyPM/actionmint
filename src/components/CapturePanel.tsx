import { useEffect, useState } from "react";
import { extractMeeting, Extraction } from "../lib/claude";
import { ActionItem, Meeting, Settings } from "../lib/types";
import { OutlookPicker, PickedSource } from "./OutlookPicker";
import { ReviewPanel } from "./ReviewPanel";
import { SAMPLE_NOTES } from "../lib/sample";

type Source = "paste" | "outlook";

interface Props {
  settings: Settings;
  openActions: ActionItem[];
  onSave: (m: Meeting, a: ActionItem[], updates: { id: string; status: ActionItem["status"]; note: string }[]) => void;
  goSettings: () => void;
}

export function CapturePanel({ settings, openActions, onSave, goSettings }: Props) {
  const [source, setSource] = useState<Source>("paste");
  const [notes, setNotes] = useState(() => sessionStorage.getItem("actionmint:draft") ?? "");
  const [picked, setPicked] = useState<PickedSource | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Extraction | null>(null);

  useEffect(() => sessionStorage.setItem("actionmint:draft", notes), [notes]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5_000_000) return setError("That file is over 5 MB. Paste the relevant part instead.");
    let text = await f.text();
    if (f.name.endsWith(".vtt")) text = vttToText(text);
    setNotes(text);
    setPicked({ kind: "file", title: f.name.replace(/\.[^.]+$/, ""), date: null, attendees: [], body: text });
  };

  const run = async () => {
    setError("");
    setResult(null);
    setBusy(true);
    setProgress(0);
    try {
      const r = await extractMeeting(
        settings,
        { notes, hintTitle: picked?.title, hintDate: picked?.date, hintAttendees: picked?.attendees },
        openActions,
        setProgress,
      );
      setResult(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <ReviewPanel
        extraction={result}
        notes={notes}
        source={picked?.kind ?? "paste"}
        openActions={openActions}
        onCancel={() => setResult(null)}
        onSave={(m, a, u) => {
          onSave(m, a, u);
          setResult(null);
          setNotes("");
          setPicked(null);
        }}
      />
    );
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h1>Capture a meeting</h1>
          <p className="muted">
            Paste notes or a transcript, upload a file, or pull a meeting or email thread from Outlook. Claude extracts
            decisions, action items, risks and open questions for you to review.
          </p>
        </div>
      </div>

      {!settings.apiKey && (
        <div className="callout">
          You need an Anthropic API key to run extraction.{" "}
          <button className="link" onClick={goSettings}>
            Add it in Settings
          </button>
          .
        </div>
      )}

      <div className="segmented">
        <button className={source === "paste" ? "on" : ""} onClick={() => setSource("paste")}>
          Paste or upload
        </button>
        <button className={source === "outlook" ? "on" : ""} onClick={() => setSource("outlook")}>
          From Outlook
        </button>
      </div>

      {source === "outlook" && (
        <OutlookPicker
          settings={settings}
          goSettings={goSettings}
          onPick={(p) => {
            setPicked(p);
            setNotes(p.body);
            setSource("paste");
          }}
        />
      )}

      {source === "paste" && (
        <>
          {picked && picked.kind !== "file" && (
            <div className="chip-row">
              <span className="chip">
                {picked.kind === "outlook-event" ? "📅" : "✉️"} {picked.title}
                {picked.date ? ` · ${picked.date}` : ""}
              </span>
              <button className="link" onClick={() => setPicked(null)}>
                clear
              </button>
            </div>
          )}
          <textarea
            className="notes"
            placeholder="Paste meeting notes, a transcript (Teams/Zoom/Meet), or an email thread…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="row between">
            <div className="row">
              <label className="btn ghost">
                Upload .txt / .md / .vtt
                <input
                  type="file"
                  accept=".txt,.md,.vtt,.csv,.json,text/*"
                  hidden
                  onChange={(e) => {
                    void onFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                className="btn ghost"
                onClick={() => {
                  setNotes(SAMPLE_NOTES);
                  setPicked(null);
                }}
              >
                Try sample notes
              </button>
              <span className="muted small">{notes.length.toLocaleString()} characters</span>
            </div>
            <div className="row">
              {!busy && !settings.apiKey && (
                <span className="small hint">
                  Add your API key in{" "}
                  <button className="link" onClick={goSettings}>
                    Settings
                  </button>{" "}
                  to extract
                </span>
              )}
              {!busy && settings.apiKey && !notes.trim() && <span className="small hint">Paste or load some notes first</span>}
              <button className="btn primary" disabled={busy || !notes.trim() || !settings.apiKey} onClick={run}>
                {busy ? `Extracting… ${progress ? `(${progress.toLocaleString()} chars)` : ""}` : "Extract actions"}
              </button>
            </div>
          </div>
          {openActions.length > 0 && (
            <p className="muted small">
              Claude will also check these notes against your {openActions.length} open action
              {openActions.length === 1 ? "" : "s"} and suggest status updates.
            </p>
          )}
        </>
      )}

      {error && <div className="callout error">{error}</div>}
    </section>
  );
}

/** Strips WebVTT timing lines so transcripts are compact. Keeps speaker tags. */
function vttToText(vtt: string): string {
  return vtt
    .split(/\r?\n/)
    .filter((l) => l.trim() && !/^WEBVTT/.test(l) && !/-->/.test(l) && !/^\d+$/.test(l.trim()) && !/^NOTE\b/.test(l))
    .map((l) => l.replace(/<v ([^>]+)>/g, "$1: ").replace(/<\/?[^>]+>/g, ""))
    .join("\n");
}
