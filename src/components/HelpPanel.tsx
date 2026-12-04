interface Props {
  goSettings: () => void;
}

export function HelpPanel({ goSettings }: Props) {
  return (
    <section className="page narrow help">
      <header className="page-head">
        <div>
          <h1>Help</h1>
          <p className="lede">Getting started, running meetings for clean notes, where your data is kept, and how to keep it safe.</p>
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
            Go to <strong>Meetings → New meeting</strong>, paste notes (or pick one from Outlook), click <strong>Extract actions</strong>,
            review, and save. If something in the notes is unclear (no owner, a vague date, a maybe-commitment), Claude asks
            up to four quick questions first; click an answer or skip.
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
          <li>
            Each week, open <strong>Reports</strong>. Write down your own Red / Amber / Green rules once (or start from the
            examples), then click <strong>Write status report</strong>. Claude rates the program against your rules,
            explains why, and drafts the update; you edit it and copy it, download it or save it as an Outlook draft.
          </li>
          <li>
            Under <strong>Reports → Calendar review</strong>, Claude reads your Outlook calendar for the week, sorts your
            time into your own categories, checks targets such as "8 hours of focus time", and suggests changes for next
            week. Only scheduling details (subject, time, organizer, number of attendees) go to Claude.
          </li>
        </ol>
      </section>

      <section className="block">
        <h2>Deliverables and the critical path</h2>
        <ol>
          <li>Go to <strong>Actions → Deliverables &amp; critical path</strong> and add a deliverable with a due date.</li>
          <li>Link actions to it: use <strong>+ Add action</strong> there, or open any action and pick its deliverable.</li>
          <li>For each action, set an <strong>estimate in days</strong> and what it <strong>waits on</strong>. An action can only start once everything it waits on is done.</li>
        </ol>
        <p className="muted small">
          ActionMint then forecasts when the deliverable will finish and highlights the <strong>critical path</strong>: the chain of actions that sets
          that date. Shortening those actions brings the date in; actions with slack can slip by that many days without changing it. Days are calendar
          days, counted from today.
        </p>
      </section>

      <section className="block">
        <h2>Run meetings so nothing gets lost</h2>
        <p>
          Claude picks up actions, risks and decisions from normal conversation, but it is most reliable when someone says
          them out loud. Phrases like these are treated as instructions and marked <span className="tag tag-cue">Dictated</span>{" "}
          on the review screen:
        </p>
        <ul className="cue-list">
          <li>“Action for Maria: send the revised budget by Friday.”</li>
          <li>“Add a risk to the RAID: the vendor may slip, owner Peter, review by 12 June.”</li>
          <li>“Log a decision: we go with option B.”</li>
          <li>“Record an assumption: building access cards are ready a week before the move.”</li>
          <li>“Add a dependency on the network team for the firewall change.”</li>
          <li>“Close the risk about the data migration, it's done.”</li>
        </ul>
        <p className="muted">
          Name an owner and a date when you can. Record the meeting with Teams transcription on, then upload the transcript
          under Meetings → New meeting. Entries already in the RAIDD log are updated rather than duplicated, and each change is
          kept in the entry's history.
        </p>
      </section>

      <section className="block">
        <h2>What's kept when you close the site</h2>
        <p className="muted">Everything is saved in this browser on this computer, not on a server.</p>
        <table className="help-table">
          <tbody>
            <tr>
              <th>Meetings, actions, RAIDD log, reports and calendar reviews</th>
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
