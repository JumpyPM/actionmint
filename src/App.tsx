import { useEffect, useMemo, useState } from "react";
import { loadData, loadSettings, saveData, saveSettings, today } from "./lib/storage";
import { ActionItem, AppData, Meeting, Settings } from "./lib/types";
import { CapturePanel } from "./components/CapturePanel";
import { ActionsPanel } from "./components/ActionsPanel";
import { MeetingsPanel } from "./components/MeetingsPanel";
import { SettingsPanel } from "./components/SettingsPanel";

type Tab = "capture" | "actions" | "meetings" | "settings";

export default function App() {
  const [data, setData] = useState<AppData>(loadData);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [tab, setTab] = useState<Tab>(() => (loadSettings().apiKey ? "capture" : "settings"));
  const [openMeetingId, setOpenMeetingId] = useState<string | null>(null);

  useEffect(() => saveData(data), [data]);
  useEffect(() => saveSettings(settings), [settings]);

  const openCount = useMemo(() => data.actions.filter((a) => a.status !== "done").length, [data.actions]);
  const overdueCount = useMemo(
    () => data.actions.filter((a) => a.status !== "done" && a.dueDate && a.dueDate < today()).length,
    [data.actions],
  );

  const addMeeting = (meeting: Meeting, actions: ActionItem[], updates: { id: string; status: ActionItem["status"]; note: string }[]) => {
    setData((d) => {
      const now = new Date().toISOString();
      const updated = d.actions.map((a) => {
        const u = updates.find((x) => x.id === a.id);
        if (!u) return a;
        return { ...a, status: u.status, notes: [a.notes, u.note].filter(Boolean).join("\n"), updatedAt: now };
      });
      return { meetings: [meeting, ...d.meetings], actions: [...actions, ...updated] };
    });
    setOpenMeetingId(meeting.id);
    setTab("meetings");
  };

  const updateAction = (id: string, patch: Partial<ActionItem>) =>
    setData((d) => ({
      ...d,
      actions: d.actions.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a)),
    }));

  const deleteAction = (id: string) => setData((d) => ({ ...d, actions: d.actions.filter((a) => a.id !== id) }));

  const deleteMeeting = (id: string) =>
    setData((d) => ({
      meetings: d.meetings.filter((m) => m.id !== id),
      actions: d.actions.filter((a) => a.meetingId !== id),
    }));

  const tabs: { id: Tab; label: string; badge?: string }[] = [
    { id: "capture", label: "Capture" },
    { id: "actions", label: "Actions", badge: openCount ? String(openCount) : undefined },
    { id: "meetings", label: "Meetings", badge: data.meetings.length ? String(data.meetings.length) : undefined },
    { id: "settings", label: "Settings" },
  ];

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <img src="./favicon.svg" alt="" width={28} height={28} />
          <div>
            <strong>ActionMint</strong>
            <span className="muted"> meetings → decisions, actions, follow-through</span>
          </div>
        </div>
        <nav className="tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? "tab active" : "tab"}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.badge && <span className={t.id === "actions" && overdueCount ? "badge warn" : "badge"}>{t.badge}</span>}
            </button>
          ))}
        </nav>
      </header>

      <main>
        {tab === "capture" && (
          <CapturePanel
            settings={settings}
            openActions={data.actions.filter((a) => a.status !== "done")}
            onSave={addMeeting}
            goSettings={() => setTab("settings")}
          />
        )}
        {tab === "actions" && (
          <ActionsPanel
            actions={data.actions}
            meetings={data.meetings}
            onUpdate={updateAction}
            onDelete={deleteAction}
            onOpenMeeting={(id) => {
              setOpenMeetingId(id);
              setTab("meetings");
            }}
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
          />
        )}
        {tab === "settings" && <SettingsPanel settings={settings} setSettings={setSettings} data={data} setData={setData} />}
      </main>

      <footer className="footer muted">
        Your notes and tracker stay in this browser. Notes are sent only to the Anthropic API (and Microsoft Graph if you
        connect Outlook).
      </footer>
    </div>
  );
}
