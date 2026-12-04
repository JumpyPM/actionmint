import { ReactNode, useEffect, useState } from "react";
import { categorizeEvents, coachCalendar } from "../lib/claude";
import { formatDate } from "../lib/dates";
import { currentAccount, listCalendar, msClientId, signIn } from "../lib/outlook";
import { today, uid } from "../lib/storage";
import { byCategory, byDay, dayRange, isMeeting, toHours, toReviewEvents, weekStats } from "../lib/time";
import {
  DEFAULT_TIME_CATEGORIES,
  parseCategories,
  ReviewEvent,
  Settings,
  TimeReview,
  TimeSuggestionAction,
} from "../lib/types";

interface Props {
  settings: Settings;
  setSettings: (s: Settings) => void;
  reviews: TimeReview[];
  onSave: (r: TimeReview) => void;
  onDelete: (id: string) => void;
  goSettings: () => void;
  header: ReactNode;
}

const ACTION_LABEL: Record<TimeSuggestionAction, string> = {
  decline: "Decline",
  shorten: "Shorten",
  delegate: "Delegate",
  make_async: "Make it async",
  reduce_frequency: "Meet less often",
  add_agenda: "Add an agenda",
  protect: "Protect it",
  reschedule: "Reschedule",
  other: "Suggestion",
};

function shiftDay(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const fmtH = (h: number) => `${h % 1 === 0 ? h : h.toFixed(1)}h`;
const booked = (r: TimeReview) => toHours(r.events.reduce((n, e) => n + e.minutes, 0));

export function TimeReviewPanel({ settings, setSettings, reviews, onSave, onDelete, goSettings, header }: Props) {
  const sorted = [...reviews].sort((a, b) => b.periodEnd.localeCompare(a.periodEnd) || b.createdAt.localeCompare(a.createdAt));
  const [from, setFrom] = useState(() => shiftDay(today(), -6));
  const [to, setTo] = useState(today);
  const [showCats, setShowCats] = useState(false);
  const [step, setStep] = useState("");
  const [error, setError] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const hasOutlook = !!msClientId(settings);
  const categories = parseCategories(settings.timeCategories || DEFAULT_TIME_CATEGORIES);

  useEffect(() => {
    if (!hasOutlook) return;
    currentAccount(settings)
      .then((a) => setSignedIn(!!a))
      .catch(() => setSignedIn(false));
  }, [settings, hasOutlook]);

  const run = async () => {
    setError("");
    try {
      if (!signedIn) {
        setStep("Signing in to Outlook…");
        await signIn(settings);
        setSignedIn(true);
      }
      setStep("Reading your calendar…");
      const nextFrom = shiftDay(to, 1);
      const nextTo = shiftDay(to, 7);
      const items = await listCalendar(settings, new Date(from + "T00:00:00"), new Date(nextTo + "T23:59:59"));
      const all = toReviewEvents(items);
      const thisWeek = all.filter((e) => e.start < new Date(nextFrom + "T00:00:00").toISOString());
      const nextWeek = all.filter((e) => !thisWeek.includes(e));
      if (!thisWeek.length) throw new Error("No calendar entries found in that period.");

      setStep(`Sorting ${thisWeek.length} entries into your categories…`);
      const assigned = await categorizeEvents(settings, categories, thisWeek);
      thisWeek.forEach((e) => (e.category = assigned.get(e.ref) ?? "Other"));

      setStep("Writing your feedback…");
      const days = dayRange(from, to);
      const prev = sorted.find((r) => r.periodEnd < from);
      const body = await coachCalendar(settings, {
        thisWeek,
        nextWeek,
        stats: weekStats(thisWeek, days, categories),
        previous: prev && {
          periodEnd: prev.periodEnd,
          bookedHours: booked(prev),
          byCategory: byCategory(prev.events, prev.categories).map((c) => ({ category: c.category, hours: c.hours })),
        },
      });
      const review: TimeReview = {
        id: uid(),
        periodStart: from,
        periodEnd: to,
        categories,
        events: thisWeek,
        nextWeekByDay: byDay(nextWeek, dayRange(nextFrom, nextTo)),
        body,
        createdAt: new Date().toISOString(),
      };
      onSave(review);
      setOpenId(review.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStep("");
    }
  };

  const opened = sorted.find((r) => r.id === openId);
  if (opened) {
    return (
      <section className="page narrow">
      <ReviewView
        review={opened}
        previous={sorted[sorted.indexOf(opened) + 1]}
        onSave={onSave}
        onBack={() => setOpenId(null)}
        onDelete={() => {
          if (confirm("Delete this review?")) {
            onDelete(opened.id);
            setOpenId(null);
          }
        }}
      />
      </section>
    );
  }

  const custom = settings.timeCategories.trim() && settings.timeCategories.trim() !== DEFAULT_TIME_CATEGORIES.trim();

  return (
    <section className="page narrow">
      {header}
      <div className="card report-new">
        <p className="muted small">
          Reads your Outlook calendar for the period and the week after it, sorts your time into your own categories,
          checks your targets and suggests changes. Only scheduling details (subject, time, organizer, number of
          attendees) are sent to Claude, not invite text.
        </p>
        <div className="field-row">
          <label className="field">
            <span>From</span>
            <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field">
            <span>To</span>
            <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
        <div className="rules">
          <button className="link" onClick={() => setShowCats((s) => !s)} aria-expanded={showCats}>
            {showCats ? "Hide" : "Show"} your categories and targets
          </button>
          <span className="muted small">
            {" "}
            · {categories.join(", ")}
            {custom ? "" : " (starter set: make them yours)"}
          </span>
          {showCats && (
            <div className="rules-edit">
              <p className="muted small">
                One category per line as <em>Name: what belongs here</em>. Add any targets underneath, in plain words.
              </p>
              <textarea
                rows={12}
                value={settings.timeCategories}
                onChange={(e) => setSettings({ ...settings, timeCategories: e.target.value })}
                aria-label="Categories and targets"
              />
              {custom && (
                <button
                  className="link small"
                  onClick={() =>
                    confirm("Replace your categories with the starter set?") &&
                    setSettings({ ...settings, timeCategories: DEFAULT_TIME_CATEGORIES })
                  }
                >
                  Reset to starter set
                </button>
              )}
            </div>
          )}
        </div>
        {!hasOutlook ? (
          <p className="hint-line">
            Connect Outlook first:{" "}
            <button className="link" onClick={goSettings}>
              Settings → Outlook
            </button>
          </p>
        ) : (
          <div>
            <button className="btn primary" disabled={!!step || !settings.apiKey || !from || !to} onClick={run}>
              {step ? "Working…" : signedIn ? "Review my calendar" : "Sign in and review my calendar"}
            </button>
          </div>
        )}
        {step && <p className="hint-line">{step}</p>}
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
          Past reviews <span className="muted">{sorted.length}</span>
        </h2>
        {sorted.length === 0 && <p className="muted">Reviews are kept here so you can see how your weeks change.</p>}
        <ul className="report-list">
          {sorted.map((r) => (
            <li key={r.id}>
              <button className="report-row" onClick={() => setOpenId(r.id)}>
                <span className="hours-pill">{fmtH(booked(r))}</span>
                <span className="report-row-main">
                  <span className="task-title">{r.body.headline}</span>
                  <span className="task-meta">
                    <span>
                      {formatDate(r.periodStart)} to {formatDate(r.periodEnd)}
                    </span>
                    <span>{r.events.filter(isMeeting).length} meetings</span>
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

function ReviewView({
  review,
  previous,
  onSave,
  onBack,
  onDelete,
}: {
  review: TimeReview;
  previous: TimeReview | undefined;
  onSave: (r: TimeReview) => void;
  onBack: () => void;
  onDelete: () => void;
}) {
  const [showEvents, setShowEvents] = useState(false);
  const b = review.body;
  const days = dayRange(review.periodStart, review.periodEnd);
  const stats = weekStats(review.events, days, review.categories);
  const cats = byCategory(review.events, review.categories);
  const total = review.events.reduce((n, e) => n + e.minutes, 0) || 1;
  const maxCat = Math.max(...cats.map((c) => c.minutes), 1);
  const thisDays = byDay(review.events, days);
  const allDays = [...thisDays.map((d) => ({ ...d, next: false })), ...review.nextWeekByDay.map((d) => ({ ...d, next: true }))];
  const maxDay = Math.max(...allDays.map((d) => d.minutes), 60);
  const prevBooked = previous ? booked(previous) : null;
  const delta = prevBooked == null ? null : Math.round((stats.booked_hours - prevBooked) * 10) / 10;
  const byRef = new Map(review.events.map((e) => [e.ref, e]));

  const setCategory = (ref: number, category: string) =>
    onSave({ ...review, events: review.events.map((e) => (e.ref === ref ? { ...e, category } : e)) });

  return (
    <section>
      <header className="page-head">
        <div>
          <p className="eyebrow">
            <button className="link" onClick={onBack}>
              ← Calendar reviews
            </button>
          </p>
          <h1>
            {formatDate(review.periodStart)} to {formatDate(review.periodEnd)}
          </h1>
        </div>
      </header>

      <div className="report-hero">
        <p className="report-headline">{b.headline}</p>
      </div>

      <div className="stat-row">
        <Stat
          label="Time booked"
          value={fmtH(stats.booked_hours)}
          sub={delta == null ? undefined : delta === 0 ? "Same as last review" : `${delta > 0 ? "+" : "−"}${fmtH(Math.abs(delta))} vs last review`}
        />
        <Stat label="Meetings" value={String(stats.meetings)} sub={`${fmtH(stats.meeting_hours)} with other people`} />
        <Stat label="Back-to-back" value={String(stats.back_to_back_meetings)} sub="meetings with no break before" />
        <Stat label="No agenda" value={String(stats.meetings_without_agenda)} sub="invites with only join details" />
      </div>

      <section className="block">
        <h2>Where your time went</h2>
        <ul className="hbar-list" aria-label="Hours by category">
          {cats.map((c) => (
            <li key={c.category} className="hbar-row" title={`${c.category}: ${fmtH(c.hours)} (${Math.round((c.minutes / total) * 100)}%)`}>
              <span className="hbar-label">{c.category}</span>
              <span className="hbar-track">
                <span className="hbar-fill" style={{ width: `${(c.minutes / maxCat) * 100}%` }} />
              </span>
              <span className="hbar-value">
                {fmtH(c.hours)} <span className="muted">{Math.round((c.minutes / total) * 100)}%</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="block">
        <h2>Hours per day</h2>
        <div className="day-chart" role="img" aria-label="Hours booked per day, this period and next week">
          {allDays.map((d, i) => {
            const dt = new Date(d.day + "T00:00:00");
            const weekend = dt.getDay() === 0 || dt.getDay() === 6;
            return (
              <div
                key={d.day}
                className={`day-col ${d.next ? "is-next" : ""} ${i === thisDays.length ? "week-split" : ""}`}
                title={`${formatDate(d.day)}: ${fmtH(toHours(d.minutes))}${d.next ? " (booked so far)" : ""}`}
              >
                <span className="day-val">{d.minutes ? fmtH(toHours(d.minutes)) : ""}</span>
                <span className="day-track">
                  <span className="day-fill" style={{ height: `${(d.minutes / maxDay) * 100}%` }} />
                </span>
                <span className={`day-label ${weekend ? "muted" : ""}`}>
                  {dt.toLocaleDateString(undefined, { weekday: "narrow" })}
                  <br />
                  {dt.getDate()}
                </span>
              </div>
            );
          })}
        </div>
        <div className="day-legend small muted">
          <span>
            <span className="key key-this" /> This period
          </span>
          {review.nextWeekByDay.length > 0 && (
            <span>
              <span className="key key-next" /> Next week, booked so far
            </span>
          )}
        </div>
      </section>

      {b.targets.length > 0 && (
        <section className="block">
          <h2>Your targets</h2>
          <ul className="simple-list">
            {b.targets.map((t, i) => (
              <li key={i} className="target-row">
                <span className={`target-status t-${t.status}`}>
                  {t.status === "met" ? "✓ Met" : t.status === "missed" ? "✗ Missed" : "? Unclear"}
                </span>
                <span>
                  {t.target}
                  <span className="sub">{t.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {b.observations.length > 0 && (
        <section className="block">
          <h2>What stands out</h2>
          <ul className="simple-list bullets">
            {b.observations.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        </section>
      )}

      {b.suggestions.length > 0 && (
        <section className="block">
          <h2>Suggested changes</h2>
          <ul className="simple-list">
            {b.suggestions.map((s, i) => {
              const e = s.ref != null ? byRef.get(s.ref) : undefined;
              return (
                <li key={i}>
                  <span className="tag">{ACTION_LABEL[s.action]}</span> <strong>{s.meeting}</strong>
                  <span className="sub">
                    {e && `${formatDate(e.start.slice(0, 10))} · ${e.minutes} min · ${e.attendees} invited · `}
                    {s.reason}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {b.look_ahead.length > 0 && (
        <section className="block">
          <h2>Next week</h2>
          <ul className="simple-list bullets">
            {b.look_ahead.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="block">
        <button className="link" onClick={() => setShowEvents((s) => !s)} aria-expanded={showEvents}>
          {showEvents ? "Hide" : "Show"} all {review.events.length} entries and their categories
        </button>
        {showEvents && (
          <>
            <p className="muted small">Change a category and the totals above update.</p>
            <table className="event-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Subject</th>
                  <th>Length</th>
                  <th>People</th>
                  <th>Category</th>
                </tr>
              </thead>
              <tbody>
                {[...review.events]
                  .sort((x, y) => x.start.localeCompare(y.start))
                  .map((e: ReviewEvent) => (
                    <tr key={e.ref}>
                      <td className="nowrap">
                        {new Date(e.start).toLocaleString(undefined, { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </td>
                      <td>
                        {e.subject}
                        {e.recurring && <span className="muted small"> · recurring</span>}
                      </td>
                      <td className="nowrap">{e.minutes} min</td>
                      <td>{e.attendees || "Just you"}</td>
                      <td>
                        <select value={e.category} onChange={(ev) => setCategory(e.ref, ev.target.value)} aria-label="Category">
                          {[...new Set([...review.categories, "Other", e.category])].map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <div className="page-foot">
        <button className="link danger" onClick={onDelete}>
          Delete review
        </button>
      </div>
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  );
}
