import { useEffect, useState } from "react";
import { Icon } from "./Icons";

interface Props {
  hasOwnData: boolean;
  onDemo: () => void;
  onOwn: () => void;
}

const TOUR = [
  { id: "review", label: "Notes → actions", icon: Icon.chat, img: "review", text: "Paste notes or a Teams transcript. Claude drafts actions, decisions and risks, and asks quick questions where the notes are unclear." },
  { id: "actions", label: "Actions", icon: Icon.check, img: "actions", text: "Every action with an owner and a date, grouped by what's overdue and what's next. Add your own any time." },
  { id: "path", label: "Critical path", icon: Icon.path, img: "critical-path", text: "Link actions to deliverables and say what waits on what. See the forecast finish and the chain of actions that sets it." },
  { id: "raidd", label: "RAIDD log", icon: Icon.log, img: "raidd", text: "Risks, assumptions, issues, dependencies and decisions from every meeting, in one log that keeps itself current." },
  { id: "checkins", label: "Check-ins", icon: Icon.send, img: "checkins", text: "One short check-in per person, drafted by Claude or written by you. Save to Outlook drafts or send after confirming." },
  { id: "report", label: "Status report", icon: Icon.report, img: "report", text: "A weekly Red / Amber / Green report rated against your own rules, compared with last week." },
  { id: "calendar", label: "Calendar review", icon: Icon.calendar, img: "calendar", text: "Where your week went, by your own categories, with targets checked and suggestions for next week." },
];

const FEATURES = [
  { icon: Icon.chat, title: "Meetings become actions", text: "Notes, transcripts or Outlook meetings in; actions with owners and dates, decisions and risks out. You review before anything is saved." },
  { icon: Icon.question, title: "Asks before it guesses", text: "No owner? “End of month”? Claude asks a few quick questions with one-click answers." },
  { icon: Icon.path, title: "Deliverables and critical path", text: "Chain actions together, estimate days, and see which ones decide your finish date, and by how much you're late." },
  { icon: Icon.log, title: "A living RAIDD log", text: "Say “add a risk to the RAID…” in a meeting and it's recorded exactly, with history from every meeting since." },
  { icon: Icon.send, title: "Check-ins that get replies", text: "Claude spots what's overdue or blocked and drafts a nudge per person, plus a request to whoever can unblock it." },
  { icon: Icon.report, title: "Weekly status in minutes", text: "Write your Red / Amber / Green rules once. Claude drafts the report, rates it, and explains why." },
];

export function Landing({ hasOwnData, onDemo, onOwn }: Props) {
  const [tour, setTour] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => setTour((i) => (i + 1) % TOUR.length), 5000);
    return () => clearInterval(t);
  }, [auto]);
  const cur = TOUR[tour];

  return (
    <div className="landing">
      <div className="landing-glow" aria-hidden />
      <header className="landing-top">
        <div className="brand">
          <img src="./favicon.svg" alt="" width={26} height={26} />
          <strong>ActionMint</strong>
        </div>
        <nav className="landing-nav">
          <a className="link" href="#tour">
            Tour
          </a>
          <a className="link" href="#features">
            Features
          </a>
          <a className="link" href="https://github.com/JumpyPM/actionmint" target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>
      </header>

      <section className="hero hero-split">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="eyebrow-dot" aria-hidden /> For program and operations managers
          </p>
          <h1>
            Keep your whole program <span className="hl">on track</span>.
          </h1>
          <p className="hero-lede">
            A free, open-source assistant for program managers: actions and deliverables with a critical path, a live
            RAIDD log, team check-ins, weekly status reports and a review of where your time goes, with Claude doing the
            drafting and meetings feeding it all.
          </p>
          <div className="cta">
            <button className="cta-primary" onClick={onDemo}>
              <span className="cta-title">
                <Icon.play /> Explore the demo
              </span>
              <span className="cta-sub">A sample program, already filled in. No sign-up, no API key.</span>
            </button>
            <button className="cta-secondary" onClick={onOwn}>
              <span className="cta-title">{hasOwnData ? "Continue with my data →" : "Start with my own data →"}</span>
              <span className="cta-sub">Uses your own Claude API key. Your data stays in your browser.</span>
            </button>
          </div>
        </div>
        <div className="hero-visual">
          <div className="browser">
            <div className="browser-bar" aria-hidden>
              <i />
              <i />
              <i />
              <span>actionmint</span>
            </div>
            <img src="./screens/critical-path.jpg" alt="ActionMint showing a deliverable that is late by one day, its critical path and a timeline" />
          </div>
          <div className="float-card fc-1" aria-hidden>
            <span className="fc-icon bad">✕</span>
            <span>
              <strong>Late by 1 day</strong>
              <small>Network and IT ready</small>
            </span>
          </div>
          <div className="float-card fc-2" aria-hidden>
            <span className="fc-icon">
              <Icon.send />
            </span>
            <span>
              <strong>5 check-ins drafted</strong>
              <small>Nothing sent until you confirm</small>
            </span>
          </div>
          <div className="float-card fc-3" aria-hidden>
            <span className="fc-icon amber">A</span>
            <span>
              <strong>Status: Amber</strong>
              <small>Was Green last week</small>
            </span>
          </div>
        </div>
      </section>

      <section className="facts-strip" aria-label="At a glance">
        <div>
          <Icon.user />
          <span>
            <strong>No sign-up</strong> nothing to install
          </span>
        </div>
        <div>
          <Icon.lock />
          <span>
            <strong>Private</strong> runs in your browser
          </span>
        </div>
        <div>
          <Icon.mail />
          <span>
            <strong>Outlook</strong> drafts and sends, after you confirm
          </span>
        </div>
        <div>
          <Icon.code />
          <span>
            <strong>Open source</strong> MIT licence
          </span>
        </div>
      </section>

      <section className="tour" id="tour">
        <h2 className="section-title">Take the tour</h2>
        <div className="tour-tabs" role="tablist" aria-label="Screens">
          {TOUR.map((t, i) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={i === tour}
              className={i === tour ? "on" : ""}
              onClick={() => {
                setTour(i);
                setAuto(false);
              }}
            >
              <t.icon />
              {t.label}
              {i === tour && auto && <span className="tour-progress" key={tour} aria-hidden />}
            </button>
          ))}
        </div>
        <div className="tour-stage" onMouseEnter={() => setAuto(false)}>
          <p className="tour-text">{cur.text}</p>
          <div className="browser">
            <div className="browser-bar" aria-hidden>
              <i />
              <i />
              <i />
              <span>actionmint · {cur.label.toLowerCase()}</span>
            </div>
            <img key={cur.id} className="tour-img" src={`./screens/${cur.img}.jpg`} alt={`ActionMint: ${cur.label}`} loading="lazy" />
          </div>
          <button className="cta-primary small-cta" onClick={onDemo}>
            <span className="cta-title">
              <Icon.play /> Try it yourself in the demo
            </span>
          </button>
        </div>
      </section>

      <section className="features" id="features">
        {FEATURES.map((f) => (
          <div key={f.title} className="feature">
            <span className="feature-icon">
              <f.icon />
            </span>
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </section>

      <section className="how">
        <h2 className="section-title">How it works</h2>
        <ol className="how-steps">
          <li>
            <span className="how-icon">
              <Icon.chat />
            </span>
            <strong>Capture</strong>
            <span>Paste notes, upload a transcript, or pick a meeting from Outlook.</span>
          </li>
          <li>
            <span className="how-icon">
              <Icon.spark />
            </span>
            <strong>Review</strong>
            <span>Claude drafts the record; you answer its questions and save.</span>
          </li>
          <li>
            <span className="how-icon">
              <Icon.check />
            </span>
            <strong>Follow through</strong>
            <span>Track actions and the critical path, check in with owners, send the weekly report.</span>
          </li>
        </ol>
      </section>

      <section className="privacy-strip">
        <span className="privacy-icon">
          <Icon.lock />
        </span>
        <p>
          <strong>No server, no account.</strong> ActionMint runs entirely in your browser. Your notes go only to
          Anthropic's API, with your own key, and to Microsoft if you connect Outlook. The demo sends nothing anywhere.
        </p>
      </section>

      <section className="final-cta">
        <h2>See it with a real-looking program in 10 seconds.</h2>
        <button className="cta-primary" onClick={onDemo}>
          <span className="cta-title">
            <Icon.play /> Explore the demo
          </span>
        </button>
      </section>

      <footer className="footer">
        Open source (MIT).{" "}
        <a className="link" href="https://github.com/JumpyPM/actionmint" target="_blank" rel="noreferrer">
          Source and setup guide on GitHub
        </a>
      </footer>
    </div>
  );
}
