import { daysFromToday, formatDate } from "../lib/dates";
import { today } from "../lib/storage";
import { ActionItem, HEALTH_LABEL, hasProgram, Settings } from "../lib/types";

interface Props {
  settings: Settings;
  actions: ActionItem[];
  setSettings: (s: Settings) => void;
  goSettings: () => void;
}

function countdown(iso: string): string {
  const n = daysFromToday(iso);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n > 1) return `in ${n} days`;
  return n === -1 ? "1 day ago" : `${-n} days ago`;
}

export function ProgramBanner({ settings, actions, setSettings, goSettings }: Props) {
  if (!hasProgram(settings)) {
    return (
      <div className="program-empty">
        <span>Add your company, team and program to see them here and give Claude more context.</span>
        <button className="link" onClick={goSettings}>
          Set up your program
        </button>
      </div>
    );
  }

  const open = actions.filter((a) => a.status !== "done");
  const overdue = open.filter((a) => a.dueDate && daysFromToday(a.dueDate) < 0).length;
  const blocked = open.filter((a) => a.status === "blocked").length;
  const owner = [settings.myName, settings.myRole].filter(Boolean).join(", ");
  const org = [settings.companyName, settings.teamName].filter(Boolean).join(" · ");

  return (
    <section className={`program program-${settings.health || "none"}`}>
      <div className="program-top">
        <div className="program-id">
          {org && <p className="eyebrow">{org}</p>}
          <h2 className="program-name">{settings.programName || "Your program"}</h2>
          {settings.programGoal && <p className="program-goal">{settings.programGoal}</p>}
        </div>
        <label className={`health health-${settings.health || "none"}`}>
          <span className="sr-only">Program status</span>
          <select
            value={settings.health}
            onChange={(e) =>
              setSettings({
                ...settings,
                health: e.target.value as Settings["health"],
                healthNote: "", // a new status needs a new reason
                healthUpdatedAt: e.target.value ? today() : "",
              })
            }
            aria-label="Program status"
          >
            <option value="">Set status</option>
            {Object.entries(HEALTH_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>

      {settings.health ? (
        <div className={`status-line status-${settings.health}`}>
          <span className="status-word">
            <span className="status-icon" aria-hidden>
              {settings.health === "on_track" ? "●" : settings.health === "at_risk" ? "▲" : "■"}
            </span>{" "}
            {HEALTH_LABEL[settings.health]}
          </span>
          {settings.healthUpdatedAt && <span className="muted small">set {countdown(settings.healthUpdatedAt)}</span>}
          <input
            className="status-note"
            value={settings.healthNote}
            placeholder="Add a one-line reason (optional), e.g. “Kitchen fit-out behind schedule”"
            onChange={(e) => setSettings({ ...settings, healthNote: e.target.value })}
            aria-label="Reason for the status"
          />
        </div>
      ) : (
        <p className="status-line status-none muted small">No status set. Choose one at the top right; it's used in your status reports.</p>
      )}

      <dl className="program-facts">
        {settings.targetDate && (
          <div>
            <dt>Target date</dt>
            <dd>
              {formatDate(settings.targetDate)} <span className="muted">· {countdown(settings.targetDate)}</span>
            </dd>
          </div>
        )}
        {settings.nextMilestone && (
          <div>
            <dt>Next milestone</dt>
            <dd>
              {settings.nextMilestone}
              {settings.nextMilestoneDate && (
                <span className="muted"> · {formatDate(settings.nextMilestoneDate)}, {countdown(settings.nextMilestoneDate)}</span>
              )}
            </dd>
          </div>
        )}
        <div>
          <dt>Open actions</dt>
          <dd>
            {open.length}
            {overdue > 0 && <span className="text-warn"> · {overdue} overdue</span>}
            {blocked > 0 && <span className="text-danger"> · {blocked} blocked</span>}
          </dd>
        </div>
        {settings.sponsor && (
          <div>
            <dt>Sponsor</dt>
            <dd>{settings.sponsor}</dd>
          </div>
        )}
        {owner && (
          <div>
            <dt>Program manager</dt>
            <dd>{owner}</dd>
          </div>
        )}
      </dl>
      <button className="link small program-edit" onClick={goSettings}>
        Edit program details
      </button>
    </section>
  );
}
