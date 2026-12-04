interface Props {
  goSettings: () => void;
}

export function HelpPanel({ goSettings }: Props) {
  return (
    <section className="page narrow help">
      <header className="page-head">
        <div>
          <h1>Help</h1>
          <p className="lede">Getting started, where your data is kept, and how to keep it safe.</p>
        </div>
      </header>

      <section className="block">
        <h2>Getting started</h2>
        <ol className="steps">
          <li>
            Create an API key in the{" "}
            <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer">
              Claude Console
            </a>{" "}
            (Settings → API keys). Add some credit and set a spending limit there.
          </li>
          <li>
            Paste the key in{" "}
            <button className="link" onClick={goSettings}>
              Settings
            </button>{" "}
            and tick <strong>Remember on this device</strong> if this is your own computer.
          </li>
          <li>
            Optionally fill in <strong>Settings → Your program</strong>: company, team, program, target date and so on.
          </li>
          <li>
            Go to <strong>New meeting</strong>, paste notes (or pick one from Outlook), click <strong>Extract actions</strong>,
            review, and save.
          </li>
          <li>
            Track progress under <strong>Actions</strong>, and open a meeting under <strong>Meetings</strong> to draft the
            follow-up email.
          </li>
          <li>
            Add your team's names and emails under <strong>Settings → Team</strong>, then use <strong>Check-ins</strong>{" "}
            to have Claude draft a short check-in for each person with open work. You review every email; nothing is sent
            until you click Send and confirm.
          </li>
        </ol>
      </section>

      <section className="block">
        <h2>What's kept when you close the site</h2>
        <p className="muted">Everything is saved in this browser on this computer, not on a server.</p>
        <table className="help-table">
          <tbody>
            <tr>
              <th>Meetings and actions</th>
              <td className="ok">Kept</td>
            </tr>
            <tr>
              <th>Program details and settings</th>
              <td className="ok">Kept</td>
            </tr>
            <tr>
              <th>Outlook connection</th>
              <td className="ok">
                Usually kept <span className="muted">(Microsoft occasionally asks you to sign in again)</span>
              </td>
            </tr>
            <tr>
              <th>Claude API key</th>
              <td className="warn">
                Only if <strong>Remember on this device</strong> is ticked. Otherwise it's forgotten when you close the tab.
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="block">
        <h2>When your data would be lost</h2>
        <ul className="bullets">
          <li>You clear your browser's history, cookies or "site data".</li>
          <li>You use a private or Incognito window. Everything disappears when it closes.</li>
          <li>You open the site in a different browser, browser profile or computer. It starts empty there.</li>
        </ul>
      </section>

      <section className="block">
        <h2>Keep your data safe</h2>
        <ul className="bullets">
          <li>
            Every so often, go to{" "}
            <button className="link" onClick={goSettings}>
              Settings
            </button>{" "}
            → <strong>Your data</strong> → <strong>Download backup</strong>. Keep the file somewhere safe.
          </li>
          <li>
            To move to another computer or browser, download a backup here and use <strong>Restore backup</strong> there.
          </li>
          <li>Only tick "Remember on this device" on a computer that only you use.</li>
        </ul>
      </section>

      <section className="block">
        <h2>Privacy</h2>
        <ul className="bullets">
          <li>ActionMint has no server and collects no data.</li>
          <li>
            Notes you extract from, and the Outlook meeting or email you pick, are sent to Claude (Anthropic) with your own
            key, along with your program details as context.
          </li>
          <li>
            Outlook permissions are requested only when needed: your calendar at sign-in, your mail on your first email
            search, drafts the first time you save one, and sending the first time you confirm Send on Check-ins. ActionMint only
            sends check-ins you review and confirm.
          </li>
          <li>
            Don't use it with confidential work or client information unless your organisation's policies allow it.
          </li>
          <li>
            To remove access: <strong>Settings → Clear all data</strong>; revoke Outlook at{" "}
            <a href="https://myapps.microsoft.com" target="_blank" rel="noreferrer">
              myapps.microsoft.com
            </a>{" "}
            (work) or{" "}
            <a href="https://account.live.com/consent/Manage" target="_blank" rel="noreferrer">
              account.live.com/consent/Manage
            </a>{" "}
            (personal); delete your key in the Claude Console.
          </li>
        </ul>
      </section>

      <section className="block">
        <h2>Something not working?</h2>
        <ul className="bullets">
          <li>
            <strong>Extract actions is greyed out:</strong> add your API key in Settings, and make sure there's text in the
            notes box.
          </li>
          <li>
            <strong>Outlook sign-in does nothing:</strong> your browser may be blocking pop-ups. Allow pop-ups for this site.
          </li>
          <li>
            <strong>The page looks out of date:</strong> press Ctrl+F5 (Cmd+Shift+R on Mac).
          </li>
          <li>
            Report problems or ideas on{" "}
            <a href="https://github.com/JumpyPM/actionmint/issues" target="_blank" rel="noreferrer">
              GitHub
            </a>
            .
          </li>
        </ul>
      </section>
    </section>
  );
}
