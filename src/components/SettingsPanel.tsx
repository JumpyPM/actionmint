import { useState } from "react";
import { exportBackup, readBackup } from "../lib/export";
import { redirectUri } from "../lib/outlook";
import { BUILT_IN_MS_CLIENT_ID } from "../config";
import { AppData, Settings } from "../lib/types";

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

  return (
    <section className="panel narrow">
      <h1>Settings</h1>

      <div className="card">
        <h2>Claude</h2>
        <p className="muted small">
          ActionMint runs entirely in your browser and calls the Anthropic API directly with your own key. Get one at{" "}
          <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">
            platform.claude.com
          </a>
          . Use a key with a spending limit, and only on a device you trust.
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
            <button className="btn ghost" onClick={() => setShowKey((s) => !s)}>
              {showKey ? "Hide" : "Show"}
            </button>
          </div>
        </label>
        <label className="check">
          <input type="checkbox" checked={settings.rememberKey} onChange={(e) => set("rememberKey", e.target.checked)} />
          Remember the key on this device (otherwise it is forgotten when the tab closes)
        </label>
        <div className="grid-2">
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
      </div>

      <div className="card">
        <h2>You and your team</h2>
        <label className="field">
          <span>Your name (used to sign follow-up emails)</span>
          <input value={settings.myName} onChange={(e) => set("myName", e.target.value)} />
        </label>
        <label className="field">
          <span>Team members, one per line (helps Claude match “Pri” or “Marcus” to the right full name)</span>
          <textarea rows={5} value={settings.team} onChange={(e) => set("team", e.target.value)} />
        </label>
      </div>

      <div className="card">
        <h2>Outlook / Microsoft 365 (optional)</h2>
        <p className="muted small">
          {BUILT_IN_MS_CLIENT_ID
            ? "Outlook is ready to use: open Capture → From Outlook and sign in. Only fill in the fields below if you use your own Microsoft app registration."
            : "Register a free “Single-page application” in Microsoft Entra ID, add the redirect URI below, and paste its Application (client) ID here. Step-by-step instructions are in the README."}
        </p>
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
          <span>Authority (leave as is unless your org requires a specific tenant)</span>
          <input value={settings.msAuthority} onChange={(e) => set("msAuthority", e.target.value.trim())} />
        </label>
      </div>

      <div className="card">
        <h2>Your data</h2>
        <p className="muted small">
          {data.meetings.length} meetings and {data.actions.length} action items are stored in this browser only. Back
          them up to move between devices.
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
            onClick={() => confirm("Delete all meetings and actions from this browser?") && setData({ meetings: [], actions: [] })}
          >
            Clear all data
          </button>
        </div>
        {msg && <div className="callout ok">{msg}</div>}
      </div>
    </section>
  );
}
