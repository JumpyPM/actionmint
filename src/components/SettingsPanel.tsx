import { useState } from "react";
import { exportBackup, readBackup } from "../lib/export";
import { redirectUri } from "../lib/outlook";
import { BUILT_IN_MS_CLIENT_ID } from "../config";
import { AppData, Settings, TeamMember } from "../lib/types";
import { uid } from "../lib/storage";
import { isDemo } from "../lib/mode";

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  data: AppData;
  setData: (d: AppData) => void;
}

export function SettingsPanel({ settings, setSettings, data, setData }: Props) {
  const [showKey, setShowKey] = useState(false);
  const [msg, setMsg] = useState("");
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setSettings({ ...settings, [k]: v });
  const setMember = (id: string, p: Partial<TeamMember>) =>
    set(
      "teamMembers",
      settings.teamMembers.map((m) => (m.id === id ? { ...m, ...p } : m)),
    );

  return (
    <section className="page narrow">
      <header className="page-head">
        <div>
          <h1>Settings</h1>
        </div>
      </header>

      {isDemo() && (
        <div className="callout">
          You're in the demo. These are sample settings, and no API key or Outlook account is needed: Claude's replies
          and the Outlook account are simulated. Feel free to change anything; use <strong>Restart demo</strong> in the
          bar above to start over.
        </div>
      )}

      <div className="card">
        <h2>Your program</h2>
        <p className="muted small">Shown at the top of Actions and given to Claude as background, so results fit your context.</p>
        <div className="field-row">
          <label className="field">
            <span>Company</span>
            <input value={settings.companyName} onChange={(e) => set("companyName", e.target.value)} placeholder="Acme Ltd" />
          </label>
          <label className="field">
            <span>Team</span>
            <input value={settings.teamName} onChange={(e) => set("teamName", e.target.value)} placeholder="Operations PMO" />
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            <span>Your name</span>
            <input value={settings.myName} onChange={(e) => set("myName", e.target.value)} />
          </label>
          <label className="field">
            <span>Your role</span>
            <input value={settings.myRole} onChange={(e) => set("myRole", e.target.value)} placeholder="Program Manager" />
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            <span>Program or project name</span>
            <input value={settings.programName} onChange={(e) => set("programName", e.target.value)} placeholder="Riverside office move" />
          </label>
          <label className="field">
            <span>Sponsor</span>
            <input value={settings.sponsor} onChange={(e) => set("sponsor", e.target.value)} placeholder="Name, title" />
          </label>
        </div>
        <label className="field">
          <span>Goal, in one sentence</span>
          <input
            value={settings.programGoal}
            onChange={(e) => set("programGoal", e.target.value)}
            placeholder="Move 120 staff to the Riverside office with no loss of service"
          />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Target date</span>
            <input type="date" value={settings.targetDate} onChange={(e) => set("targetDate", e.target.value)} />
          </label>
          <label className="field">
            <span>Status</span>
            <select value={settings.health} onChange={(e) => set("health", e.target.value as Settings["health"])}>
              <option value="">Not set</option>
              <option value="on_track">On track</option>
              <option value="at_risk">At risk</option>
              <option value="off_track">Off track</option>
            </select>
          </label>
        </div>
        <div className="field-row">
          <label className="field">
            <span>Next milestone</span>
            <input value={settings.nextMilestone} onChange={(e) => set("nextMilestone", e.target.value)} placeholder="Move weekend" />
          </label>
          <label className="field">
            <span>Milestone date</span>
            <input type="date" value={settings.nextMilestoneDate} onChange={(e) => set("nextMilestoneDate", e.target.value)} />
          </label>
        </div>
      </div>

      <div className="card">
        <h2>Claude</h2>
        <p className="muted small">
          Create a key in the{" "}
          <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">
            Claude Console
          </a>
          . It is only sent to Claude. Set a spending limit there.
        </p>
        <label className="field">
          <span>Anthropic API key</span>
          <div className="row">
            <input
              className="grow"
              type={showKey ? "text" : "password"}
              autoComplete="off"
              placeholder="sk-ant-…"
              value={settings.apiKey}
              onChange={(e) => set("apiKey", e.target.value.trim())}
            />
            <button className="btn quiet" onClick={() => setShowKey((s) => !s)}>
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.rememberKey} onChange={(e) => set("rememberKey", e.target.checked)} />
          Remember on this device
        </label>
        <details className="advanced">
          <summary>Advanced</summary>
          <div className="field-row">
          <label className="field">
            <span>Model</span>
            <input value={settings.model} onChange={(e) => set("model", e.target.value.trim())} />
          </label>
          <label className="field">
            <span>Effort</span>
            <select value={settings.effort} onChange={(e) => set("effort", e.target.value as Settings["effort"])}>
              <option value="low">Low — fastest, cheapest</option>
              <option value="medium">Medium — balanced</option>
              <option value="high">High — most careful</option>
            </select>
          </label>
          </div>
        </details>
      </div>

      <div className="card">
        <h2>Appearance</h2>
        <div className="segmented" role="radiogroup" aria-label="Theme">
          {(
            [
              ["light", "Light"],
              ["dark", "Dark"],
              ["system", "Match my computer"],
            ] as const
          ).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={settings.theme === v} className={settings.theme === v ? "on" : ""} onClick={() => set("theme", v)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="card" id="team">
        <h2>Team</h2>
        <p className="muted small">
          Used to match first names in notes to the right person, and to address check-in emails. Emails you type on a
          check-in are saved here automatically.
        </p>
        {settings.teamMembers.length > 0 && (
          <div className="team-table">
            <div className="team-row team-header" aria-hidden>
              <span>Name</span>
              <span>Email</span>
              <span>Role</span>
              <span />
            </div>
            {settings.teamMembers.map((m) => (
              <div key={m.id} className="team-row">
                <input
                  aria-label="Name"
                  placeholder="Full name"
                  value={m.name}
                  onChange={(e) => setMember(m.id, { name: e.target.value })}
                />
                <input
                  aria-label="Email"
                  type="email"
                  placeholder="name@company.com"
                  value={m.email}
                  onChange={(e) => setMember(m.id, { email: e.target.value.trim() })}
                />
                <input
                  aria-label="Role"
                  placeholder="Role (optional)"
                  value={m.role}
                  onChange={(e) => setMember(m.id, { role: e.target.value })}
                />
                <button
                  className="icon-btn"
                  aria-label={`Remove ${m.name || "member"}`}
                  title="Remove"
                  onClick={() => set("teamMembers", settings.teamMembers.filter((x) => x.id !== m.id))}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        <button
          className="btn quiet add-member"
          onClick={() => set("teamMembers", [...settings.teamMembers, { id: uid(), name: "", email: "", role: "" }])}
        >
          + Add person
        </button>
      </div>

      <div className="card">
        <h2>Outlook</h2>
        <p className="muted small">
          {BUILT_IN_MS_CLIENT_ID
            ? "Ready to use. Go to Meetings → New meeting → From Outlook and sign in with your Microsoft account."
            : "To connect Outlook, register a free Microsoft app and enter its ID below. The README has step-by-step instructions."}
        </p>
        <details className="advanced" open={!BUILT_IN_MS_CLIENT_ID}>
          <summary>{BUILT_IN_MS_CLIENT_ID ? "Use your own Microsoft app instead" : "Microsoft app details"}</summary>
          <label className="field">
            <span>Redirect URI to register</span>
            <input readOnly value={redirectUri()} onFocus={(e) => e.target.select()} />
          </label>
          <label className="field">
            <span>Application (client) ID</span>
            <input
              placeholder={BUILT_IN_MS_CLIENT_ID ? `Built in: ${BUILT_IN_MS_CLIENT_ID}` : "00000000-0000-0000-0000-000000000000"}
              value={settings.msClientId}
              onChange={(e) => set("msClientId", e.target.value.trim())}
            />
          </label>
          <label className="field">
            <span>Authority (change only if your organisation requires a specific tenant)</span>
            <input value={settings.msAuthority} onChange={(e) => set("msAuthority", e.target.value.trim())} />
          </label>
        </details>
      </div>

      <div className="card">
        <h2>Your data</h2>
        <p className="muted small">
          {data.meetings.length} meetings and {data.actions.length} action items are stored in this browser only. They are
          lost if you clear your browser data or use a private window, so download a backup now and then. A backup also
          moves your data to another browser or computer.
        </p>
        <div className="row wrap">
          <button className="btn" onClick={() => exportBackup(data)}>
            Download backup
          </button>
          <label className="btn">
            Restore backup
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const d = await readBackup(f);
                  if (confirm(`Replace current data with ${d.meetings.length} meetings and ${d.actions.length} actions?`)) {
                    setData(d);
                    setMsg("Backup restored.");
                  }
                } catch (err) {
                  setMsg(err instanceof Error ? err.message : String(err));
                }
              }}
            />
          </label>
          <button
            className="btn danger"
            onClick={() => confirm("Delete all meetings, actions, deliverables, the RAIDD log, reports and time reviews from this browser?") && setData({ meetings: [], actions: [], raidd: [], reports: [], timeReviews: [], deliverables: [] })}
          >
            Clear all data
          </button>
        </div>
        {msg && <div className="callout ok">{msg}</div>}
      </div>
    </section>
  );
}
