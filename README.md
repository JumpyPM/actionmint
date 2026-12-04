# ActionMint

**Keep your whole program on track: actions, deliverables and the critical path, a RAIDD log, check-ins, status reports and calendar reviews, with Claude doing the drafting.**

**[Try the live demo →](https://jumpypm.github.io/actionmint/)** It's a sample program, already filled in, with no sign-up and no API key.

ActionMint is a free, open-source web app for program and operations managers. Paste meeting notes or a transcript, or pull a meeting or email thread straight from Outlook. Claude extracts:

- **Action items** with owner, due date (relative dates like "next Wednesday" are resolved), priority, and the exact quote that supports each one
- **RAIDD log entries**: risks, assumptions, issues, dependencies and decisions, with owner, impact, review date and response
- **Open questions** and the next meeting
- **Status updates to actions and log entries you already track.** If someone says "the SSO request is done" or "close the risk about the vendor", ActionMint suggests that change instead of adding a duplicate.
- **Clarifying questions.** When the notes are unclear in a way that matters (a high-priority task with no owner, "end of month", two people called John, a maybe-commitment, a risk that may already be an issue), Claude asks up to four quick questions with one-click answers. Answers about owners, dates and types fill in straight away; anything else can be sent back so Claude re-reads the notes with your answers. Answers are kept with the meeting.
- **Spoken cues.** Say it in the meeting ("add a risk to the RAID: the vendor may slip, owner Peter, review by 12 June", "log a decision: we go with option B", "action for Maria: budget by Friday") and Claude records exactly that, marked *Dictated*.

You review and edit everything before it's saved. Then you:

- **Track actions** across all your meetings, grouped by when they're due (Overdue, Next 7 days, Later), and tick them off as they're done
- **Add your own actions** with **+ Add action**, not just ones that came from a meeting
- **Plan deliverables and see the critical path** (Actions → Deliverables & critical path). Create deliverables with a due date, link actions to them, give each action an estimate in days and say what it waits on (loops are refused). ActionMint works out each deliverable's forecast finish, whether it's on time or late and by how many days, the critical path (the chain of actions that sets the finish date), and how much slack every other action has, shown on a timeline with dependency arrows. Actions that are waiting on unfinished work are marked in the list.
- **Keep one RAIDD log** across all meetings: filter by type, owner and status, edit entries, add your own, see each entry's history, and export to CSV
- **Write the weekly status report.** Write your own Red / Amber / Green rules once (a starter set is included). Pick the period and audience, and Claude drafts the report from that period's meetings, completed and upcoming actions, and RAIDD changes. It rates each area (for example schedule, scope, resources, risks) against your rules, says which rule set each status, compares with last week, and lists what it couldn't check (such as budget) so you can add it. Edit, then copy, download as Markdown, or save as an Outlook draft. Past reports are kept so you can see the trend.
- **Review where your time went** (Reports → Calendar review). ActionMint reads your Outlook calendar for the week and the week after. Claude sorts each entry into your own categories (for example program delivery, stakeholders, my team, focus time), and the app adds up the hours. Claude then checks your targets ("at least 8 hours of focus time"), points out patterns (back-to-backs, meetings with no agenda, large meetings where you're only an attendee), and suggests specific changes, such as making a recurring meeting async or protecting focus blocks. You can change any entry's category and the charts update. Reviews are kept so you can compare weeks.
- **See your program at a glance**: a banner with your company, team, program goal, sponsor, status (on track / at risk / off track), countdowns to the target date and next milestone, and open, overdue and blocked counts
- **Follow up**: download minutes, or have Claude draft the follow-up email and save it straight to your Outlook Drafts
- **Check in with your team**: add names and emails under *Settings → Team*, then open **Check-ins**. Claude reviews every open action, flags what's at risk and why, and drafts one short, tailored check-in per owner (plus an "unblock" request to whoever can help with a blocked item). You can also **write your own check-in**: pick the person and, optionally, which of their actions it's about, and start from a short template. You edit them, then copy, open in your mail app, save as Outlook drafts, or send after confirming. Actions show when each owner was last checked in.

The program details you enter are also given to Claude as background, so extractions and emails fit your context. Light and dark modes are included.

| Review before saving | Action tracker |
|---|---|
| ![Review screen](docs/review.png) | ![Tracker](docs/tracker.png) |

## How it works

- **No backend.** It's a static site, so you can host it for free on GitHub Pages. Everything runs in your browser.
- **Bring your own key.** Each user enters their own [Anthropic API key](https://platform.claude.com/settings/keys). The key is kept for the browser tab only, unless you tick "remember". It is sent only to `api.anthropic.com`.
- **Your data stays local.** Meetings and actions live in the browser's `localStorage`. Use *Settings → Download backup* to move them between devices.
- **Reliable output.** Extraction uses Claude's structured outputs, so responses always match a strict schema. It defaults to `claude-opus-5-5` at medium effort, and you can change both in Settings. Server-side refusal fallback is enabled.

## Try it

**Live app: https://jumpypm.github.io/actionmint/**

The site opens on a short welcome page with two choices:

- **Explore the demo.** This opens a fictional program (a 180-person office move) already populated with meetings and their notes, actions, a RAIDD log, past status reports and a calendar review. Every feature works, including extracting a new meeting with clarifying questions, preparing check-ins, writing a status report, reviewing the calendar and "sending" emails. No API key or Outlook account is needed: Claude's replies and the Outlook account are simulated, and nothing is sent anywhere. Demo data is stored separately from your own; *Restart demo* resets it.
- **Start with my own data.** This uses your own Claude API key and, optionally, your Outlook account:

1. Create an API key in the [Claude Console](https://platform.claude.com) (Settings → API keys) and paste it into ActionMint's **Settings**.
2. Optionally, fill in **Settings → Your program** (company, team, program, target date and so on).
3. Go to **Meetings → New meeting → Use sample notes → Extract actions**, review the results, and save.
4. To use Outlook, go to **Meetings → New meeting → From Outlook → Sign in to Outlook**. On the hosted app this works with any Microsoft work or personal account, with no setup.

## Where your data is saved

Everything is saved in your browser on your computer, not on a server. The in-app **Help** page (top bar) has the same guide.

| What | After closing and reopening the site |
|---|---|
| Meetings, actions, RAIDD log, reports and calendar reviews | Kept |
| Program details and settings | Kept |
| Outlook connection | Usually kept (Microsoft occasionally asks you to sign in again) |
| Claude API key | Only if **Remember on this device** is ticked in Settings |

**Your data is lost** if you clear your browser's cookies or site data, use a private/Incognito window, or open the site in a different browser, profile or computer.

**To keep it safe:**
- Download a backup now and then: **Settings → Your data → Download backup**.
- Restore it on any browser or computer with **Restore backup**.

## Quick start (local)

Requires Node.js 20 or later.

```bash
npm install
```

```bash
npm run dev
```

Open the URL it prints, add your API key in **Settings**, then click **Meetings → New meeting → Use sample notes → Extract actions**.

## Publish on GitHub Pages

1. Create a new GitHub repository and push this code to its `main` branch.
2. In the repository, go to **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. The included workflow (`.github/workflows/deploy.yml`) builds and deploys on every push to `main`. Your app will be at `https://<your-user>.github.io/<repo-name>/`.

## Connect Outlook / Microsoft 365 (optional)

Outlook access uses Microsoft Graph with sign-in in the browser (MSAL). The hosted app at jumpypm.github.io already has this set up. If you deploy your own copy, register your own free app, put its ID in `src/config.ts` (or enter it in Settings), and follow these steps.

> With a personal Microsoft account (Outlook.com/Hotmail), the Entra admin center turns you away. Sign in at [portal.azure.com](https://portal.azure.com) instead, create a free Azure account if asked, and search for **App registrations**.


1. Go to the [Microsoft Entra admin center](https://entra.microsoft.com) → **App registrations** → **New registration**.
2. **Name:** ActionMint. **Supported account types:** pick "Accounts in any organizational directory and personal Microsoft accounts", or only your organization's.
3. **Redirect URI:** platform **Single-page application (SPA)**, value = the URL shown in ActionMint's *Settings → Outlook → Use your own Microsoft app instead → Redirect URI*. Examples: `http://localhost:5173/` for dev, or `https://<your-user>.github.io/<repo-name>/` once deployed. You can add both.
4. Click **Register**, copy the **Application (client) ID**, and paste it into ActionMint's Settings.
5. You don't need to add API permissions in advance. ActionMint requests *delegated* permissions only when a feature needs them: `User.Read` and `Calendars.Read` at sign-in, `Mail.Read` on the first email search, `Mail.ReadWrite` the first time you save a draft, and `Mail.Send` only the first time you confirm **Send** on the Check-ins page. Some organisations require an admin to approve them.

If your organization only allows single-tenant apps, set *Authority* in Settings to `https://login.microsoftonline.com/<your-tenant-id>`.

What it reads:

- **Recent meetings:** calendar events from the last 14 days, with subject, attendees and the event body (agenda, invite text, or notes pasted into the event).
- **Email threads:** a search of your mailbox. Useful for status emails or notes someone circulated.

> Teams meeting transcripts are not read automatically, because that needs extra admin-granted permissions. Download the transcript (`.vtt` or `.docx` → copy text) and upload or paste it. ActionMint strips VTT timestamps for you.

## Privacy

- **No server, no data collection.** ActionMint has no server and collects no data. Your meetings, actions, RAIDD log, reports, calendar reviews and settings are stored only in your browser (`localStorage`).
- **What goes to Anthropic.** The notes you extract from, and any Outlook meeting or email you choose to use, are sent to the Anthropic API using your own API key. Your program details (company, team, program name and so on) are sent with them as context. When you prepare check-ins or write a status report, the relevant actions, RAIDD entries, meeting summaries, your RAG rules and any notes you add are sent too. A calendar review sends the scheduling details of that period's calendar entries (subject, day and time, length, organizer name, number of attendees, Outlook categories) and your categories and targets; invite text is not sent. [Anthropic's terms and privacy policy](https://www.anthropic.com/legal/privacy) apply to that data.
- **What Outlook access is used for.** ActionMint asks Microsoft for permissions step by step, only when you use a feature:
  - **Signing in:** read your profile and calendar (`User.Read`, `Calendars.Read`).
  - **First email search:** read your mail (`Mail.Read`).
  - **First "Save as Outlook draft":** create drafts (`Mail.ReadWrite`).
  - **First "Send" on Check-ins:** send mail as you (`Mail.Send`).

  ActionMint only sends the check-in emails you review and confirm, from your own account. It never sends anything on its own or in the background. Your team directory (names, emails, roles) is stored in your browser and sent to Claude as context when you prepare check-ins. Only the single meeting or email you select is sent to Claude. Your Microsoft sign-in token stays in your browser.
- **Work and client data.** Do not use ActionMint with confidential employer or client information unless your organisation's policies on AI tools and data handling allow it. Many organisations require an administrator to approve apps that read mail, and the approval request is visible to your IT team. Check with them first.
- **Who publishes the sign-in.** On the hosted app, Microsoft sign-in goes through this deployment's app registration, so Microsoft shows it as the app you are granting access to. The app ID in `src/config.ts` is a public identifier, not a secret, and gives no one else access to your data. You can use your own registration instead (see "Connect Outlook").
- **Removing access.** Delete your data with *Settings → Clear all data*. Revoke Outlook access at [myapps.microsoft.com](https://myapps.microsoft.com) for work accounts, or [account.live.com/consent/Manage](https://account.live.com/consent/Manage) for personal accounts. Delete your API key in the Claude Console.

## Security

- **API key in the browser.** Calling the Anthropic API from a browser (the SDK's `dangerouslyAllowBrowser` mode) means your API key is held in the browser. That's acceptable for a personal tool. Use a key with a **spending limit**, and don't turn on "Remember on this device" on shared computers.
- **For a team, use a proxy.** If several people use it, add a small server-side proxy that holds one key and authenticates users, so no key is in anyone's browser. The Claude calls are isolated in `src/lib/claude.ts` to make that swap easy.

## Project structure

```
src/
  config.ts            Built-in Microsoft app ID for this deployment
  lib/claude.ts        Claude prompts, schemas (Zod), program context and API calls
  lib/outlook.ts       Microsoft sign-in and Graph calls (events, mail search, drafts, send)
  lib/storage.ts       localStorage persistence
  lib/dates.ts         Friendly dates and countdowns
  lib/mode.ts          Demo vs own-data mode (stored separately)
  demo/                The demo's sample program, simulated Claude replies and simulated Outlook
  lib/time.ts          Calendar review totals (hours by category and day, back-to-backs)
  lib/export.ts        CSV, Markdown minutes, JSON backup
  components/          New meeting, Review, Actions, RAIDD log, Check-ins, Reports, Calendar review, Program banner, Meetings, Follow-up, Settings
```

## Ideas for next versions

- Several programs with a switcher, and a full milestones list
- Read replies to check-ins and let Claude propose status updates
- Jira / Asana / Planner export
- Shared team workspace (needs a backend)

## License

MIT
