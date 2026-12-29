# Shift roster (סידור משימות וחופשות)

A Hebrew duty scheduler and leave planner for a small team, built as a single-page claude.ai Artifact.
It schedules recurring tasks (guard duty, kitchen, patrols, …) fairly over a whole rotation, plans
leave with an exact solver, warns about short rest and leave-morning clashes, and gives the team a
read-only public link.

**Free to use, change and build on. Original design by Yamin Friedman** — please keep that credit (see
[License and credit](#license-and-credit)).

## What's here

| Path | Contents |
|---|---|
| `app/shift-roster.html` | The app. The built-in public snapshot (`<script id="pubsnap">`) is empty (`null`): no team data is included. |
| `app/highs.js`, `app/highs.wasm` | The HiGHS solver the leave planner loads from the same folder. |
| `CLAUDE.md` | Instructions for Claude (or another AI assistant) on how to work with the app and its data. |
| `tests/` | Automatic tests on a made-up team (`node tests/run.js`); GitHub runs them on every push. |
| `tools/` | Optional scripts that run the app's own code against a local copy of the database: checks, fairness totals, optimizer, patrol solver, public snapshot. |
| `docs/architecture.html` | Diagram of the app. |

## Quick start (Claude Code)

The repository is private: accept the GitHub invite first, and sign in to GitHub on your machine
(`gh auth login`, from the [GitHub CLI](https://cli.github.com)), or the clone fails with
"could not read Username".

```
git clone https://github.com/Yamin-Friedman/shift-roster.git
cd shift-roster
claude
```

Then say: **"Set up my own copy of the shift roster."** Claude Code reads `CLAUDE.md` automatically and
publishes your own private copy of the app (with its own empty database), then helps you add your team.
You need a claude.ai account with Claude Code signed in to it. Nothing from anyone else's team comes with it.

## Setting it up by hand

1. Open Claude (claude.ai) and ask it to publish `app/shift-roster.html` as an Artifact, with
   `app/highs.js` and `app/highs.wasm` as supporting files and these capabilities:

   ```json
   {"artifact": {}, "downloads": {}, "sample": {}, "user": {},
    "db": {"rules": [
      {"path": "", "read": "view", "write": "admin"},
      {"path": "leavereq", "read": "admin", "write": "admin"},
      {"path": "series", "read": "admin", "write": "admin"},
      {"path": "leaveplans", "read": "admin", "write": "admin"},
      {"path": "alts", "read": "admin", "write": "admin"}]}}
   ```

   The person who publishes it owns it and is the manager. Give other managers edit access from the
   page's Share menu; everyone else gets view access or the public link.
2. In the app: add the team (people and their qualifications such as מפקד / נהג / חובש), the task
   types (length, people per task, rest needed after it), then the recurring tasks, then the leave
   plan.
3. Give Claude `CLAUDE.md` (and fill in its "Team preferences" section) whenever you want help:
   rebuilding a week, swapping people, checking fairness, or explaining the schedule.
4. When the schedule is ready, press **פרסום לקישור הציבורי** in the app and share the public link
   with the team.

The app only works as a published Artifact: it keeps its data in the Artifact's database.

## Main rules built into the app

- Rest after a task: per task type (`restH`), otherwise 2× the task length (`config.restRatio`).
  Optional preferred rest (`restPrefH`) the optimizer aims for; a soft note shows when a gap is under it.
- Nights in a row per task type: `noNightRepeat` (never two) or `nightRunMax` (at most N).
- Leave mornings: nobody on a task past 06:00 on the day they leave; people coming back are
  available from 10:00.
- Fairness: whole-rotation hour totals, including credit for leave and absences, plus day-by-day
  evenness.
- Workers can have a join date (`start`) and a leaving date (`end`). Absences whose reason starts
  with "מחלה" show as sick in the leave views and Excel; the public view only says "לא בבסיס".
- The leave tab and its PDF/Excel export open on the newest **approved** leave plan.
- All dates and hours are Israel time on any device; recurring tasks keep their hours across clock changes.

## Safety and the team

- **History (היסטוריה)**: every manager change is logged with what it was before and after, and any action can be
  put back (changes made again since are shown as conflicts). Kept 60 days.
- **Backups**: a full copy of the data once a day while a manager has the app open (the last 14 are kept), one
  before every restore, and any time on demand. A backup can be downloaded as a file and restored from one.
- **Change notices**: the schedule screen lists the people whose shifts changed since they were last told, with a
  ready WhatsApp message (what changed, the coming week and a personal link).
- **Personal view**: `#me-<id>` opens one person's shifts. The device remembers what it showed last time and lists
  what was added, cancelled or moved since; "add to calendar" saves the shifts as an `.ics` file.
- **Health check** of the next two weeks, two-step swap suggestions, safe saves that never overwrite a change made
  meanwhile, and an optional automatic publish of the public link.

## Tools

```
shift-roster.html   # the page (copy of app/shift-roster.html)
live/               # local copy of the database: one folder per collection, one JSON file per document
tools/              # npm install ; pip install -r requirements.txt
```

See `CLAUDE.md` for what each script does. No database contents are included in this repository.

### Team rules, sick calls, capacity, swaps, weekly summary

- **Team rules** (settings → כללי הצוות): a fixed person in a role (e.g. the standby driver, with a next-in-line and a
  fallback qualification), at most N of a task in a row, and fill order (one task always full, shortages go to
  another). Plus: people back from leave take the first task from the time they are back. Auto-fill follows them,
  and the health check flags where they aren't kept.
- **Someone can't come**: mark a person away from now until a time, and see two refill options (only his tasks, or
  also the tasks around them) before saving.
- **People vs places**: for each coming day (4 weeks, and inside each leave plan), people on base against how many
  the tasks need with required and preferred rest.
- **Swap requests**: on the public link a team member taps "לא יכול להגיע" on a shift and sends the manager a
  WhatsApp message listing who can take it with full rest; each name is a link the manager confirms in one tap.
- **The week ahead**: a card on the schedule screen with what needs fixing in the next 7 days, and a copyable summary.

## License and credit

This app is free for anyone to use, copy, change and expand upon, including for your own team or in your own
projects, under the [MIT License](LICENSE).

The one condition: **give recognition to Yamin Friedman for the original design.** Keep the `LICENSE` file (with its
copyright line) in any copy or version you share, and credit the original wherever you describe or publish your
version, for example:

> Based on the shift roster app originally designed by Yamin Friedman.

The HiGHS solver files in `app/` come from the HiGHS project under its own MIT license.
