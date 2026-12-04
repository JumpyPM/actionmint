import { useEffect, useState } from "react";
import { extractMeeting, Extraction } from "../lib/claude";
import { ActionItem, Meeting, Settings } from "../lib/types";
import { OutlookPicker, PickedSource } from "./OutlookPicker";
import { ReviewPanel } from "./ReviewPanel";
import { SAMPLE_NOTES } from "../lib/sample";
import { formatDate } from "../lib/dates";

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
    <section className="page narrow">
      <header className="page-head">
        <div>
          <h1>New meeting</h1>
          <p className="lede">Paste notes or a transcript, or bring one in from Outlook.</p>
        </div>
      </header>

      <div className="segmented">
        <button className={source === "paste" ? "on" : ""} onClick={() => setSource("paste")}>
          Paste notes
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
                {picked.kind === "outlook-event" ? "Meeting" : "Email"}: {picked.title}
                {picked.date ? ` · ${formatDate(picked.date)}` : ""}
              </span>
              <button className="link small" onClick={() => setPicked(null)}>
                Clear
              </button>
            </div>
          )}
          <div className="composer">
            <textarea
              className="notes"
              placeholder="Paste meeting notes, a Teams/Zoom transcript, or an email thread…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <div className="composer-foot">
              <div className="row">
                <label className="link">
                  Upload file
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
                <span className="sep" aria-hidden>
                  ·
                </span>
                <button
                  className="link"
                  onClick={() => {
                    setNotes(SAMPLE_NOTES);
                    setPicked(null);
                  }}
                >
                  Use sample notes
                </button>
              </div>
              <button className="btn primary" disabled={busy || !notes.trim() || !settings.apiKey} onClick={run}>
                {busy ? "Extracting…" : "Extract actions"}
              </button>
            </div>
          </div>
          <p className="hint-line">
            {busy ? (
              progress ? `Claude is writing… ${progress.toLocaleString()} characters so far` : "Claude is reading your notes…"
            ) : !settings.apiKey ? (
              <span className="text-warn">
                Add your API key in{" "}
                <button className="link" onClick={goSettings}>
                  Settings
                </button>{" "}
                to extract actions.
              </span>
            ) : openActions.length > 0 ? (
              `Claude will also check these notes against your ${openActions.length} open action${openActions.length === 1 ? "" : "s"}.`
            ) : (
              "You'll review everything before it's saved."
            )}
          </p>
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
