# Working on the shift roster with Claude

This file tells an AI assistant (Claude) how to run and change the team's shift roster
(סידור משימות וחופשות). Give it to Claude at the start of a conversation, or keep it in the
repository so Claude Code loads it automatically.

## What the app is

- A single-page Hebrew (RTL) app, `app/shift-roster.html`, published as a **claude.ai Artifact**.
  Everything lives in the artifact's shared **database**, so the page only works when published as an
  Artifact, not when opened as a plain file.
- The team manager owns the artifact. Team members open a **public link** that shows a read-only
  copy of the upcoming schedule, built into the page (`<script id="pubsnap">`).
- Two parts: **סידור עבודה** (duty schedule: who does which task when) and **תוכנית חופשות**
  (leave plan: who is home on which day, solved with the HiGHS solver).

## Setting up a new copy

When the user asks to set up their own copy (or has no artifact link yet), do this:

1. Load the `artifact-capabilities` skill, then publish `app/shift-roster.html` with the Artifact tool
   as a **new** artifact (no `url`), with `files` mapping `highs.js` → `app/highs.js` and
   `highs.wasm` → `app/highs.wasm`, and these `capabilities`:
   ```json
   {"artifact": {}, "downloads": {}, "sample": {}, "user": {},
    "db": {"rules": [
      {"path": "", "read": "view", "write": "admin"},
      {"path": "leavereq", "read": "admin", "write": "admin"},
      {"path": "series", "read": "admin", "write": "admin"},
      {"path": "leaveplans", "read": "admin", "write": "admin"},
      {"path": "alts", "read": "admin", "write": "admin"},
      {"path": "changelog", "read": "admin", "write": "admin"},
      {"path": "backups", "read": "admin", "write": "admin"},
      {"path": "backupparts", "read": "admin", "write": "admin"},
      {"path": "notify", "read": "admin", "write": "admin"}]}}
   ```
2. Set `const APP_URL=''` in `app/shift-roster.html` to the new artifact's link and republish to the
   same URL (personal leave links in messages use it). Don't commit that change back to a shared repo.
3. Give the user the link and walk them through the first data: qualifications (`config/main`),
   people, task types, recurring tasks, then the leave plan. Offer to enter it for them with
   `ArtifactData` if they paste a list.
4. Suggest they fill in "Team preferences" below in their local `CLAUDE.md`.

## First steps in a new conversation

1. Ask for the artifact link if you don't have it. Read it with the Artifact tool (`action: "read"`)
   and save the page to a local file before changing anything.
2. Read the data with the `ArtifactData` tool (`list` on each collection, `out_dir` to save one JSON
   file per document). Keep that folder as the local copy for checks (see Tools).
3. Note today's date and the team's time zone (default `Asia/Jerusalem`). All times in the database
   are epoch milliseconds (UTC); always convert to local time when talking to the manager. The app itself works in
   Israel time (`Asia/Jerusalem`, the `TZ` constant) whatever the device's clock setting, and recurring tasks keep
   their hour of day across clock changes.

## The database

| Collection | One document per | Main fields |
|---|---|---|
| `workers` | person | `name`, `quals` (qualification ids), `active`, `start`/`end` (join / leave date `YYYY-MM-DD`), `unavail` [{`s`,`e`,`note`,`credit`}] (absences; a note starting with "מחלה" shows as sick), `prefs`, `noShifts`, `noLeave`, `offsetHours`, `note` |
| `tasktypes` | kind of task | `name`, `durH`, `slots` (one entry per person: a qualification id or `""`), `weight` (0 = doesn't count for fairness), `restH` (rest needed after it), `restPrefH` (preferred rest), `noNightRepeat`, `nightRunMax`, `exclQ` (qualifications that may not do it), `color`, `archived` (deleted but kept for the history: hidden from new tasks) |
| `series` | recurring task | `typeId`, `start`, `end`, `everyH`, `durH`, `slots`, `win` {`from`,`to`} (hours of day), `skip` (indexes not to create), `exclude` (worker ids), `dowSlots` |
| `shifts` | one task occurrence | `typeId`, `start`, `end`, `slots` [{`q`,`w`,`lk`}] (qualification, worker id, locked), `seriesId`, `seriesIdx`, `note`, `exclude` |
| `config` | `main` only | `quals` [{`id`,`name`,`short`}], `restRatio` (default rest = ratio × task length, usually 2), `prefTol`, `autoPub` (publish the public copy automatically after 3 idle minutes), `rules` (team rules: `owner` {`types`,`q`,`people`,`dual`,`fallbackQ`}, `maxRun` {`types`,`n`,`exempt`}, `order` {`first`,`last`}; `off` disables one), `returnFirst` |
| `leaveplans` | leave plan | `name`, `status` (`approved` applies to the schedule), `start`, `days`, `off` {workerId: [dates]}, `minPresent`, `minQual`, `pins`, `maxGap`, … |
| `leavereq` | leave request | `w`, `from`/`to` or `dow`, `kind`, `note` |
| `leavepub`, `alts`, `art` | | mirror of the approved plan for the team, alternative schedules, artwork |
| `changelog` | one manager action (or one part of a large one) | `op`, `part`, `parts`, `at`, `by` (user id), `label`, `items` [{`col`,`id`,`before`,`after`}] — the history screen; kept 60 days |
| `backups` / `backupparts` | daily full copy / its text in parts | `at`, `kind` (`auto`, `manual`, `pre` = just before a restore), `parts`, `counts` / `b`, `i`, `t` |
| `notify` | `main` only | `at`, `base` {workerId: {`to`, `l`: ["id\|typeId\|start\|end\|name"]}} — the shifts each person was last told about |

Access rules: everyone with the link can read the root collections; only the owner/editors write.
`leavereq`, `series`, `leaveplans`, `alts`, `changelog`, `backups`, `backupparts`, `notify` are managers-only.

Writes made through the database tools (not the app) are not in the app's history screen. Before a large change
made that way, make a backup: open the app's **היסטוריה** screen and press **גיבוי עכשיו** (or ask the manager to).

## Rules for changing data

- **Show before saving.** For any change that moves other people, show the manager a short table
  (shift, now → proposed, and what it costs: rest, fairness, leave mornings). Save only after they
  agree. A direct instruction ("give X's shift to Y") can be saved right away; say what it breaks.
- **Pin every write.** Read a document, then write with `if_version` set to the version you read.
  Use `batch` (max 50 writes, atomic). If a write is refused because the version changed, re-read
  that document and redo it; never overwrite someone else's change.
- **Deleting a shift that belongs to a series**: also add its `seriesIdx` to the series' `skip`
  list in the same batch, or the app recreates it the next time it's opened.
- **Changing a shift's times**: update `start`/`end` on the shift itself; the series won't touch an
  existing shift.
- **Changing a series' end** directly in the database: also cut the shift that now runs past the new end, or
  stretch the one the old end had cut short. (The app's own end-date dialog does this by itself.)
- **Publishing the public copy**: don't hand-patch `pubsnap`; rebuild it with `buildPublicCopy(Date.now())` in the
  page (as the app's publish button does), or the app will show "unpublished changes" forever.
- **New block of tasks** (e.g. "from Thursday 07:00 we switch to patrols"): create a `series` per
  recurring task (its `end` clips the last shift), add one-off shifts for odd first/last pieces,
  fill people, check, show, then save all in one batch.
- **Don't change task-type rules** (`restH`, weights, slots) to make one schedule fit; ask first.
  Simulate rule changes in a local copy and report what would change.
- **Publishing**: saving to the database does not update the public link. After the manager asks,
  republish: either the manager presses **פרסום לקישור הציבורי** in the app, or rebuild the snapshot
  locally (`tools/mkpub.js`) and publish the page with the Artifact tool to the same URL (keep its
  capabilities). Don't republish without being asked.
- Write any user-facing Hebrew text in the app in the masculine form (no "זמין/ה" slashes).

## Scheduling rules the manager expects

These are built into the app (`issues()` in the page) or have been the team's standing rules. Check
every proposal against all of them.

1. **No overlaps, qualifications respected** (each slot's `q`), nobody on leave or unavailable.
2. **Rest**: after a task the person needs `restH` hours, or `restRatio` × its length. Long tasks
   (e.g. kitchen, 12-hour duty) usually have their own `restH`. Report anyone short, in hours.
3. **Leave mornings**: nothing past 06:00 on the morning someone goes on leave (before 06:00 is
   allowed but flag it). **Returning** people start after 10:00 on the day they come back.
4. **No 3am → 7am** (a night task ending ~03:00–04:00 followed by one starting ~06:00–08:00).
5. **Nights in a row**: avoid 3 or more; respect `noNightRepeat` / `nightRunMax`.
6. **Fairness is measured over the whole rotation**, including credit for leave and absences
   (`buildCtx().load` in the app), not per week. Report the spread (highest − lowest) and who is
   above/below average. Spread the heavy tasks (kitchen, 12-hour duty) evenly over time too.
7. **Fixed tasks keep their headcount**; if short, take people from the lowest-priority task.
8. For 8-hour rotations (patrols): prefer 16h between two shifts. When there are too few people for
   that, minimize the number of 8h gaps and spread them; say how many are unavoidable and why
   (count the places versus the people on base).

Trade-offs (rest vs fairness vs leave mornings) are the manager's call. When you can't satisfy
everything, give 2–3 concrete options with numbers, recommend one, and let them choose.

## Team preferences

Fill this in for your team. These are examples of the kind of rule that belongs here:

- A specific person always drives a specific task when on base.
- Someone who shouldn't get kitchen duty, or who doesn't want extra leave.
- Max 2 of a certain task in a row.
- No half weekends: Friday and Saturday off always go to the same person.
- People who prefer to work together.

## Automatic tests

`node tests/run.js` (after `npm install --prefix tools`) runs the app on a made-up team (`tests/fixture.js`) as a
manager under three device time zones, then as a team member and as a public-link visitor, and checks scheduling,
rest and leave rules, series ends, clock changes, safe saves, history and restore, backups, change notices and the
personal view. GitHub runs it on every push (`.github/workflows/tests.yml`); `git config core.hooksPath .githooks`
runs it before each push from your machine too, after a privacy check (`tools/privacy-check.js`): the push stops if
`APP_URL` or the public snapshot is filled in, or if any word listed in `.git/private-words` (one per line: team
names, your artifact link; that file is never committed) appears in a file or commit message. Add a check to `tests/suite.js` with every fix. Never put real
team data in the tests.

## Tools (optional, for Claude Code or any machine with Node and Python)

Copy the database into a local folder (one subfolder per collection, one `<id>.json` per document,
the document's fields only) and put the page next to it:

```
shift-roster.html
live/           # local copy of the database
tools/          # npm install  (jsdom);  pip install pulp highspy  (for the solver)
```

- `node run_core.js ../shift-roster.html ../live check_core.js 2026-12-22T07:00:00+02:00 2026-12-29T07:00:00+02:00`
  — health check of a window: empty slots, conflicts, leave mornings, rest, 3am→7am, nights in a row,
  hours per person.
- `node run_core.js ../shift-roster.html ../live load_core.js "" "" load.json` — whole-rotation load
  per person and the spread.
- `node fix2.js ../live empty out.json` — fill empty slots with the app's own optimizer
  (`all` instead of `empty` re-optimizes a window: env `FROM`, `TO` in epoch ms, `IT` iterations).
- `python ilp_patrols.py ../live <shiftIdPrefix> baseload.json out.json --exclude "names"` — exact
  solver for a run of multi-person shifts (patrols): minimizes 8h gaps, nights in a row, night shifts
  on leave mornings and unfairness. Get `baseload.json` from `load_core.js` with those shifts emptied.
- `node ev.js ../live "<expression>"` — evaluate any expression inside the app.
- `node mkpub.js ../live ../shift-roster.html` — rebuild the public snapshot inside the page.

Workflow: change the local copy → run the checks → compare before/after → show the manager → write
the same changes to the database with pinned versions → keep the local copy in sync → publish when
asked.

## Talking to the manager

- Plain language, short. Tables for schedules and before/after comparisons. Names, days and local
  times, never ids or epoch numbers.
- Be exact about what was saved and what wasn't. If a check found a problem, say it, with numbers.
- If something they ask for can't be done (nobody qualified, rest or leave rules), explain why in one
  or two sentences and offer the closest options.
