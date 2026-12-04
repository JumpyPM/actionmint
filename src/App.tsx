import { useEffect, useMemo, useState } from "react";
import { loadData, loadSettings, resetDemo, saveData, saveSettings, today } from "./lib/storage";
import { getMode, hasOwnData, switchMode } from "./lib/mode";
import { Landing } from "./components/Landing";
import { ActionItem, AppData, Deliverable, RaiddEntry, Settings, StatusReport, TimeReview } from "./lib/types";
import { ReportsPanel } from "./components/ReportsPanel";
import { SaveBundle } from "./components/ReviewPanel";
import { RaiddPanel } from "./components/RaiddPanel";
import { CapturePanel } from "./components/CapturePanel";
import { ActionsPanel } from "./components/ActionsPanel";
import { MeetingsPanel } from "./components/MeetingsPanel";
import { SettingsPanel } from "./components/SettingsPanel";
import { ProgramBanner } from "./components/ProgramBanner";
import { HelpPanel } from "./components/HelpPanel";
import { CheckInsPanel } from "./components/CheckInsPanel";

type Tab = "capture" | "actions" | "raidd" | "checkins" | "reports" | "meetings" | "settings" | "help";

export default function App() {
  const [mode] = useState(getMode);
  const [showLanding, setShowLanding] = useState(() => mode === null);
  if (showLanding)
    return (
      <Landing
        hasOwnData={hasOwnData()}
        onDemo={() => (mode === "demo" ? setShowLanding(false) : switchMode("demo"))}
        onOwn={() => (mode === "own" ? setShowLanding(false) : switchMode("own"))}
      />
    );
  return <Workspace demo={mode === "demo"} onAbout={() => setShowLanding(true)} />;
}

function Workspace({ demo, onAbout }: { demo: boolean; onAbout: () => void }) {
  const [data, setData] = useState<AppData>(loadData);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [tab, setTab] = useState<Tab>(() =>
    demo ? "actions" : !loadSettings().apiKey ? "settings" : loadData().actions.length ? "actions" : "capture",
  );
  const [openMeetingId, setOpenMeetingId] = useState<string | null>(null);

  useEffect(() => saveData(data), [data]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);
  useEffect(() => {
    document.title = settings.programName ? `${settings.programName} · ActionMint` : "ActionMint";
  }, [settings.programName]);

  const isDark =
    settings.theme === "dark" ||
    (settings.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const toggleTheme = () => setSettings((s) => ({ ...s, theme: isDark ? "light" : "dark" }));

  const openCount = useMemo(() => data.actions.filter((a) => a.status !== "done").length, [data.actions]);
  const overdueCount = useMemo(
    () => data.actions.filter((a) => a.status !== "done" && a.dueDate && a.dueDate < today()).length,
    [data.actions],
  );

  const addMeeting = ({ meeting, actions, updates, raidd, raiddUpdates }: SaveBundle) => {
    setData((d) => {
      const now = new Date().toISOString();
      const updated = d.actions.map((a) => {
        const u = updates.find((x) => x.id === a.id);
        if (!u) return a;
        return {
          ...a,
          status: u.status,
          completedAt: u.status === "done" ? now : a.completedAt,
          notes: [a.notes, u.note].filter(Boolean).join("\n"),
          updatedAt: now,
        };
      });
      const log = d.raidd.map((e) => {
        const u = raiddUpdates.find((x) => x.id === e.id);
        if (!u) return e;
        return {
          ...e,
          status: u.status ?? e.status,
          severity: u.severity ?? e.severity,
          owner: u.owner ?? e.owner,
          dueDate: u.dueDate ?? e.dueDate,
          history: [...e.history, { date: meeting.date ?? now.slice(0, 10), meetingId: meeting.id, note: u.note }],
          updatedAt: now,
        };
      });
      return { ...d, meetings: [meeting, ...d.meetings], actions: [...actions, ...updated], raidd: [...raidd, ...log] };
    });
    setOpenMeetingId(meeting.id);
    setTab("meetings");
  };

  const updateAction = (id: string, patch: Partial<ActionItem>) =>
    setData((d) => ({
      ...d,
      actions: d.actions.map((a) => {
        if (a.id !== id) return a;
        const now = new Date().toISOString();
        const completedAt =
          patch.status === undefined ? a.completedAt : patch.status === "done" ? (a.status === "done" ? a.completedAt : now) : null;
        return { ...a, ...patch, completedAt, updatedAt: now };
      }),
    }));

  const deleteAction = (id: string) =>
    setData((d) => ({
      ...d,
      actions: d.actions.filter((a) => a.id !== id).map((a) => (a.dependsOn?.includes(id) ? { ...a, dependsOn: a.dependsOn.filter((x) => x !== id) } : a)),
    }));
  const addAction = (a: ActionItem) => setData((d) => ({ ...d, actions: [a, ...d.actions] }));
  const saveDeliverable = (x: Deliverable) =>
    setData((d) => ({
      ...d,
      deliverables: d.deliverables.some((y) => y.id === x.id) ? d.deliverables.map((y) => (y.id === x.id ? x : y)) : [...d.deliverables, x],
    }));
  const deleteDeliverable = (id: string) =>
    setData((d) => ({
      ...d,
      deliverables: d.deliverables.filter((x) => x.id !== id),
      actions: d.actions.map((a) => (a.deliverableId === id ? { ...a, deliverableId: null } : a)),
    }));

  const upsertRaidd = (entry: RaiddEntry) =>
    setData((d) => ({
      ...d,
      raidd: d.raidd.some((e) => e.id === entry.id)
        ? d.raidd.map((e) => (e.id === entry.id ? { ...entry, updatedAt: new Date().toISOString() } : e))
        : [entry, ...d.raidd],
    }));
  const saveReport = (r: StatusReport) =>
    setData((d) => ({
      ...d,
      reports: d.reports.some((x) => x.id === r.id) ? d.reports.map((x) => (x.id === r.id ? r : x)) : [r, ...d.reports],
    }));
  const saveTimeReview = (r: TimeReview) =>
    setData((d) => ({
      ...d,
      timeReviews: d.timeReviews.some((x) => x.id === r.id)
        ? d.timeReviews.map((x) => (x.id === r.id ? r : x))
        : [r, ...d.timeReviews],
    }));
  const deleteTimeReview = (id: string) => setData((d) => ({ ...d, timeReviews: d.timeReviews.filter((r) => r.id !== id) }));
  const deleteReport = (id: string) => setData((d) => ({ ...d, reports: d.reports.filter((r) => r.id !== id) }));
  const deleteRaidd = (id: string) => setData((d) => ({ ...d, raidd: d.raidd.filter((e) => e.id !== id) }));
  const openRisks = useMemo(
    () => data.raidd.filter((e) => e.status === "open" && (e.type === "risk" || e.type === "issue")).length,
    [data.raidd],
  );

  const deleteMeeting = (id: string) =>
    setData((d) => ({
      ...d,
      meetings: d.meetings.filter((m) => m.id !== id),
      actions: d.actions.filter((a) => a.meetingId !== id),
      raidd: d.raidd.filter((e) => e.meetingId !== id),
    }));

  const tabs: { id: Tab; label: string; badge?: string }[] = [
    { id: "meetings", label: "Meetings" },
    { id: "actions", label: "Actions", badge: openCount ? String(openCount) : undefined },
    { id: "raidd", label: "RAIDD", badge: openRisks ? String(openRisks) : undefined },
    { id: "checkins", label: "Check-ins" },
    { id: "reports", label: "Reports" },
    { id: "settings", label: "Settings" },
    { id: "help", label: "Help" },
  ];

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={onAbout} title="About ActionMint">
          <img src="./favicon.svg" alt="" width={24} height={24} />
          <strong>ActionMint</strong>
          {(settings.companyName || settings.programName) && (
            <span className="brand-context">
              {[settings.companyName, settings.programName].filter(Boolean).join(" · ")}
            </span>
          )}
        </button>
        <div className="nav-right">
        <nav className="tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id || (t.id === "meetings" && tab === "capture")}
              className={tab === t.id || (t.id === "meetings" && tab === "capture") ? "tab active" : "tab"}
              onClick={() => {
                if (t.id === "meetings") setOpenMeetingId(null); // the tab always opens the list
                setTab(t.id);
              }}
            >
              {t.label}
              {t.badge && <span className={t.id === "actions" && overdueCount ? "badge warn" : "badge"}>{t.badge}</span>}
            </button>
          ))}
        </nav>
        <button
          className="theme-btn"
          onClick={toggleTheme}
          title={isDark ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        >
          {isDark ? "☀" : "☾"}
        </button>
        </div>
      </header>

      {demo && (
        <div className="demo-bar">
          <span>
            <strong>Demo</strong> · a sample program with made-up data. Everything works; nothing is sent anywhere.
          </span>
          <span className="demo-bar-actions">
            <button
              className="link"
              onClick={() => {
                if (confirm("Start the demo again from the beginning? Changes you made in the demo are discarded.")) {
                  resetDemo();
                  window.location.reload();
                }
              }}
            >
              Restart demo
            </button>
            <button className="btn small primary" onClick={() => switchMode("own")}>
              Use my own data
            </button>
          </span>
        </div>
      )}

      <main>
        {tab === "capture" && (
          <CapturePanel
            settings={settings}
            openActions={data.actions.filter((a) => a.status !== "done")}
            raidd={data.raidd}
            onSave={addMeeting}
            goSettings={() => setTab("settings")}
            onBack={() => {
              setOpenMeetingId(null);
              setTab("meetings");
            }}
          />
        )}
        {tab === "actions" && (
          <div className="page">
            <ProgramBanner
              settings={settings}
              actions={data.actions}
              setSettings={setSettings}
              goSettings={() => setTab("settings")}
            />
          </div>
        )}
        {tab === "actions" && (
          <ActionsPanel
            actions={data.actions}
            meetings={data.meetings}
            deliverables={data.deliverables}
            team={settings.teamMembers}
            onAdd={addAction}
            onSaveDeliverable={saveDeliverable}
            onDeleteDeliverable={deleteDeliverable}
            onUpdate={updateAction}
            onDelete={deleteAction}
            onOpenMeeting={(id) => {
              setOpenMeetingId(id);
              setTab("meetings");
            }}
          />
        )}
        {tab === "raidd" && (
          <RaiddPanel
            entries={data.raidd}
            meetings={data.meetings}
            onSave={upsertRaidd}
            onDelete={deleteRaidd}
            onOpenMeeting={(id) => {
              setOpenMeetingId(id);
              setTab("meetings");
            }}
          />
        )}
        {tab === "reports" && (
          <ReportsPanel
            settings={settings}
            setSettings={setSettings}
            meetings={data.meetings}
            actions={data.actions}
            raidd={data.raidd}
            reports={data.reports}
            onSave={saveReport}
            onDelete={deleteReport}
            timeReviews={data.timeReviews}
            onSaveTime={saveTimeReview}
            onDeleteTime={deleteTimeReview}
            goSettings={() => setTab("settings")}
          />
        )}
        {tab === "meetings" && (
          <MeetingsPanel
            settings={settings}
            meetings={data.meetings}
            actions={data.actions}
            openId={openMeetingId}
            setOpenId={setOpenMeetingId}
            onUpdateAction={updateAction}
            onDeleteMeeting={deleteMeeting}
            onNew={() => setTab("capture")}
          />
        )}
        {tab === "settings" && <SettingsPanel settings={settings} setSettings={setSettings} data={data} setData={setData} />}
        {tab === "help" && <HelpPanel goSettings={() => setTab("settings")} />}
        {tab === "checkins" && (
          <CheckInsPanel
            settings={settings}
            setSettings={setSettings}
            actions={data.actions}
            meetings={data.meetings}
            raidd={data.raidd}
            onUpdateAction={updateAction}
            goSettings={() => setTab("settings")}
          />
        )}
      </main>

      <footer className="footer">
        {demo ? "Demo data is kept in this browser, separately from your own." : "Your data is saved only in this browser."}{" "}
        <button className="link" onClick={() => setTab("help")}>
          How to keep it safe
        </button>
        {" · "}
        <button className="link" onClick={onAbout}>
          About ActionMint
        </button>
      </footer>
    </div>
  );
}
