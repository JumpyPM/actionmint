import { useEffect, useState } from "react";
import { extractMeeting, Extraction } from "../lib/claude";
import { ActionItem, RaiddEntry, Settings } from "../lib/types";
import { OutlookPicker, PickedSource } from "./OutlookPicker";
import { Clarification, ReviewPanel, SaveBundle } from "./ReviewPanel";
import { SAMPLE_NOTES } from "../lib/sample";
import { isDemo } from "../lib/mode";
import { DEMO_TODAY_NOTES } from "../demo/data";
import { formatDate } from "../lib/dates";

type Source = "paste" | "outlook";

interface Props {
  settings: Settings;
  openActions: ActionItem[];
  raidd: RaiddEntry[];
  onSave: (b: SaveBundle) => void;
  goSettings: () => void;
  onBack: () => void;
}

export function CapturePanel({ settings, openActions, raidd, onSave, goSettings, onBack }: Props) {
  const [source, setSource] = useState<Source>("paste");
  const [notes, setNotes] = useState(
    () => sessionStorage.getItem(isDemo() ? "actionmint:demo:draft" : "actionmint:draft") ?? (isDemo() ? DEMO_TODAY_NOTES : ""),
  );
  const [picked, setPicked] = useState<PickedSource | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Extraction | null>(null);
  const [clarifications, setClarifications] = useState<Clarification[]>([]);
  const [round, setRound] = useState(0);
  const [refining, setRefining] = useState(false);

  useEffect(() => sessionStorage.setItem(isDemo() ? "actionmint:demo:draft" : "actionmint:draft", notes), [notes]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5_000_000) return setError("That file is over 5 MB. Paste the relevant part instead.");
    let text = await f.text();
    if (f.name.endsWith(".vtt")) text = vttToText(text);
    setNotes(text);
    setPicked({ kind: "file", title: f.name.replace(/\.[^.]+$/, ""), date: null, attendees: [], body: text });
  };

  /** Reads the notes. With clarifications, re-reads them using the program manager's answers. */
  const run = async (clar: Clarification[] = []) => {
    const refine = clar.length > 0;
    setError("");
    if (refine) setRefining(true);
    else {
      setResult(null);
      setBusy(true);
      setProgress(0);
    }
    try {
      const r = await extractMeeting(
        settings,
        { notes, hintTitle: picked?.title, hintDate: picked?.date, hintAttendees: picked?.attendees, clarifications: clar },
        openActions,
        raidd,
        setProgress,
      );
      setClarifications(clar);
      setResult(r);
      setRound((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setRefining(false);
    }
  };

  if (result) {
    return (
      <>
      {error && <div className="page"><div className="callout error">{error}</div></div>}
      <ReviewPanel
        key={round}
        extraction={result}
        priorClarifications={clarifications}
        refining={refining}
        onRefine={(c) => void run(c)}
        notes={notes}
        source={picked?.kind ?? "paste"}
        openActions={openActions}
        raidd={raidd}
        onCancel={() => setResult(null)}
        onSave={(b) => {
          onSave(b);
          setResult(null);
          setNotes("");
          setPicked(null);
          setClarifications([]);
        }}
      />
      </>
    );
  }

  return (
    <section className="page narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow">
            <button className="link" onClick={onBack}>
              ← Meetings
            </button>
          </p>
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
                    setNotes(isDemo() ? DEMO_TODAY_NOTES : SAMPLE_NOTES);
                    setPicked(null);
                  }}
                >
                  Use sample notes
                </button>
              </div>
              <button className="btn primary" disabled={busy || !notes.trim() || !settings.apiKey} onClick={() => void run()}>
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
            ) : isDemo() ? (
              "Demo: these are today's sample notes. Claude's reply is pre-written, so it's the same whatever you paste."
            ) : openActions.length > 0 || raidd.some((e) => e.status === "open") ? (
              "Claude will also check these notes against your open actions and RAIDD log."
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
