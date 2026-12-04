interface Props {
  hasOwnData: boolean;
  onDemo: () => void;
  onOwn: () => void;
}

const FEATURES = [
  {
    title: "Meetings become actions",
    text: "Paste notes or a Teams transcript, or pick a meeting from Outlook. Claude pulls out actions with owners and dates, decisions, risks and open questions, and you review everything before it's saved.",
  },
  {
    title: "Asks before it guesses",
    text: "If the notes are unclear, such as a task with no owner or “end of month”, Claude asks you a few quick questions with one-click answers.",
  },
  {
    title: "A RAIDD log that keeps itself current",
    text: "Risks, assumptions, issues, dependencies and decisions from every meeting in one log. Say “add a risk to the RAID…” in a meeting and it's recorded exactly.",
  },
  {
    title: "Team check-ins",
    text: "Claude spots what's overdue, blocked or at risk, and drafts one short check-in per person, plus a request to whoever can unblock a stuck item. Nothing is sent until you confirm.",
  },
  {
    title: "Weekly status report",
    text: "Write your own Red / Amber / Green rules once. Claude drafts the week's report, rates it against your rules, says why, and compares it with last week.",
  },
  {
    title: "Where your week went",
    text: "A review of your Outlook calendar by your own categories, with your targets checked and specific suggestions for next week.",
  },
];

export function Landing({ hasOwnData, onDemo, onOwn }: Props) {
  return (
    <div className="landing">
      <header className="landing-top">
        <div className="brand">
          <img src="./favicon.svg" alt="" width={24} height={24} />
          <strong>ActionMint</strong>
        </div>
        <a className="link" href="https://github.com/JumpyPM/actionmint" target="_blank" rel="noreferrer">
          View on GitHub
        </a>
      </header>

      <section className="hero">
        <p className="eyebrow">For program and operations managers</p>
        <h1>Turn meetings into follow-through.</h1>
        <p className="hero-lede">
          ActionMint is a free, open-source assistant that uses Claude to turn your meeting notes into actions, a live
          RAIDD log, team check-ins and a weekly status report, so nothing agreed in a meeting gets lost.
        </p>

        <div className="cta">
          <button className="cta-primary" onClick={onDemo}>
            <span className="cta-title">Explore the demo →</span>
            <span className="cta-sub">A sample program, already filled in. No sign-up, no API key.</span>
          </button>
          <button className="cta-secondary" onClick={onOwn}>
            <span className="cta-title">{hasOwnData ? "Continue with my data" : "Start with my own data"}</span>
            <span className="cta-sub">Uses your own Claude API key. Your data stays in your browser.</span>
          </button>
        </div>
      </section>

      <section className="features">
        {FEATURES.map((f) => (
          <div key={f.title} className="feature">
            <h3>{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
      </section>

      <section className="how">
        <h2>How it works</h2>
        <ol>
          <li>
            <strong>Capture.</strong> Paste notes, upload a transcript, or pick a meeting or email from Outlook.
          </li>
          <li>
            <strong>Review.</strong> Claude drafts the record; you answer its questions, untick anything wrong, and save.
          </li>
          <li>
            <strong>Follow through.</strong> Track actions, keep the RAIDD log, check in with owners, and send the
            weekly report.
          </li>
        </ol>
      </section>

      <section className="privacy-strip">
        <p>
          <strong>No server, no account.</strong> ActionMint runs entirely in your browser. Your notes go only to
          Anthropic's API, with your own key, and to Microsoft if you connect Outlook. The demo sends nothing anywhere.
        </p>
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
