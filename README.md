# Drillbook

**Runbooks that tell you when they have gone stale.**

A runbook is the list of steps a team follows when something breaks. Runbooks go out of date quietly: a command is renamed, a permission changes, and nobody finds out until the next outage.

Drillbook makes that visible. Teams practise runbooks as drills or follow them in real incidents, and record whether each step worked. From that evidence, every runbook gets a confidence score that **falls over time** until someone proves it again.

![Runbook list, least trusted first](docs/screenshots/board.png)

## Features

- **Confidence score that decays.** Each runbook shows its score today, a 120-day forecast, and how many days are left before it needs another drill.
- **Proof tied to wording.** Rewriting a step's instruction or command clears its proof, because nobody has tried the new version. Fixing a title does not.
- **Live runs.** Several people can work through the same incident, and each sees the others' progress immediately. If two people record the same step, only the first is accepted.
- **Problems lead to fixes.** A failed step needs a note. The note stays beside the step, including in the editor, until the step is rewritten or works again.
- **Warnings during a run.** If a step went wrong last time, the note appears when someone reaches it again.
- **Safe editing.** If someone saved while you were editing, your save is refused rather than overwriting theirs. Older versions are kept.
- **Incident report.** Copy a finished run as Markdown for a postmortem.
- **Teams.** Separate workspaces, invite codes, and owner and member roles.

| Runbook | Live incident |
|---|---|
| ![Runbook page](docs/screenshots/runbook.png) | ![Live incident](docs/screenshots/incident.png) |

The page turns dark only during a live incident, so it cannot be mistaken for a drill.

## Technologies

| Part | Used |
|---|---|
| Database | MongoDB, Mongoose |
| API | Node.js, Express 5, Zod (validation), JWT in an httpOnly cookie, Helmet, Pino (logs) |
| Frontend | React 19, React Router, Vite, plain CSS |
| Live updates | Server-Sent Events |
| Quality | Vitest, Supertest, ESLint, GitHub Actions |

## Setup

You need Node.js 20 or newer (22 recommended) and MongoDB running locally or a MongoDB Atlas connection string.

```bash
npm install
cp server/.env.example server/.env
```

Set `JWT_SECRET` in `server/.env`. This command generates one:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Run

```bash
npm run seed   # optional: demo workspace with made-up history
npm run dev    # open http://localhost:5173
```

Demo accounts created by the seed: `asha@drillbook.example` (owner) and `ravi@drillbook.example` (member). The password for both is `drillbook-demo`. To see live updates, sign in to each in a different browser and open the same run.

To run the production build, use `npm run build` and then `npm start`. Express serves the app and the API at http://localhost:4000. With `NODE_ENV=production` the session cookie is sent only over HTTPS.

## Test

```bash
npm test
npm run lint
```

The API tests use a real MongoDB at `127.0.0.1:27017` (change it with `TEST_MONGO_URI`). They only touch databases named `drillbook_test_*`, which they delete afterwards.

They cover the scoring rules, sign-in, access between workspaces, simultaneous edits, simultaneous step results, paging, reports and live updates.

## Architecture

```text
React (client/)  --  JSON + Server-Sent Events  -->  Express (server/)  -->  MongoDB
```

```text
server/src
  domain/       scoring, fingerprints, reports: pure functions, no database
  modules/      auth, runbooks, runs: routes -> validation -> service
  models/       Mongoose schemas
  middleware/   session, validation, error format
client/src
  pages/        one file per screen
  components/   shared pieces
  lib/          API client, session, hooks
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the scoring formula, the API and the main design decisions.

## Known limitations

- Live updates work within one server process. Several instances would need a shared channel such as Redis.
- Drillbook shows commands for people to copy. It never runs them.
- There is no password reset or email verification.
- The scoring constants are reasoned defaults, not values fitted to real incident data.
- API tests are automated. The browser workflows were checked with a script that is not part of this repository.

## AI development experience

### Code0

I used the Code0 VS Code extension for three development activities.

**1. Adding a feature: warnings during a run**
- **How Code0 helped:** it changed the run page so that a step shows what went wrong last time, and hides the warning if the step has been reworded since. It also added two API tests.
- **What I verified:** I started a drill, opened the step that had failed before, and saw the correct warning.
- **Outcome:** the feature works. The warning itself has no automated test, because the client has no test runner.

![Warning on a step that failed last time](docs/screenshots/warning.png)

**2. Writing tests: the Markdown report**
- **How Code0 helped:** it wrote seven tests, covering finished and active runs, special characters in notes, and rounding of minutes.
- **What I verified:** I ran the full suite, and all 43 tests passed.
- **Outcome:** the report code is now tested directly. The tests found no bugs.

**3. Understanding the code: simultaneous step results**
- **How Code0 helped:** it explained how `resolveStep` stops two people from recording the same step, and why a find followed by a save would not be safe.
- **What I verified:** the test suite includes a case where two people record the same step at once, and only one is accepted.
- **Outcome:** no change was needed.

**What I learned about prompting it:** Code0 took my first mention of "Task 3" to mean tests for the new warning, not for the report. Naming the exact file and cases to cover in the next prompt gave the right result.

The same activities are in [docs/CODE0_LOG.md](docs/CODE0_LOG.md).

### Other AI tools

I used Claude Code to build the first version of the application, review the changes made with Code0, and help write this documentation.
