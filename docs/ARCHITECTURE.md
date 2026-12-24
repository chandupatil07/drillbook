# Architecture

## Data model

| Collection | Holds | Notes |
|---|---|---|
| `users` | name, email, password hash, role | Belongs to one workspace |
| `workspaces` | name, invite code | The access boundary: every runbook and run query filters by it |
| `runbooks` | current steps, version, older versions | Old versions are embedded, limited to 50 |
| `runs` | a copy of the steps, plus the outcome of each | The source of all evidence |

A step has two identifiers:

- `key` is random and stays the same across versions. It answers "is this the same step?"
- `fingerprint` is a hash of the instruction and command. It answers "does it still say the same thing?"

## Confidence score

Every recorded outcome is a piece of evidence.

| Outcome | Value |
|---|---|
| Worked | 1 |
| Needed a workaround | 0.5 |
| Failed | 0 |
| Skipped | Not counted |

Its weight starts at 1 for a drill or 1.5 for an incident, and halves every `halfLifeDays`:

```text
weight  = kindWeight * 0.5 ^ (ageDays / halfLifeDays)
step    = sum(weight * value) / (sum(weight) + 0.35)
runbook = 100 * (0.6 * weighted average of steps + 0.4 * weakest critical step)
```

- The constant `0.35` represents doubt. Without it, one success would mean 100%, and the score would never fall, because the decay would cancel out of the fraction.
- Critical steps count three times in the average. The weakest one also counts separately, because one broken critical step can stop a recovery. If a runbook has no critical steps, the score is just the average.

**Example.** One successful drill today of a runbook whose steps all worked: `1 / 1.35 = 0.74`, so the score is 74.

A score of 70 or more is Ready, 45 to 69 is Fading, and below 45 is At risk.

The score is calculated when it is read and never stored, so no scheduled job is needed and it cannot be out of date. With no new evidence the score can only fall, so the "drill within N days" value is found with a binary search.

The code is in `server/src/domain/confidence.js`.

## Design decisions

**Simultaneous step results.** Reading a step, checking that it is pending and then saving would let two people both pass the check. Instead, `resolveStep` puts "still pending" in the filter of a single `findOneAndUpdate`. MongoDB applies that atomically, so the second request matches nothing and gets a 409.

**Simultaneous edits.** The editor sends the version it started from, and the update only matches if that is still the current version.

**Old versions inside the runbook document.** Saving an edit and keeping the previous version is then one atomic write. Separate collections would need a transaction, which requires a MongoDB replica set.

**Runs copy their steps.** Editing a runbook during an incident does not change the steps under the people using it, and old reports stay accurate.

**Server-Sent Events, not WebSockets.** Updates only flow from server to browser. SSE is plain HTTP, uses the same cookie, and reconnects by itself. After reconnecting, the server sends the full run, so nothing is missed.

**Session in a cookie, not localStorage.** An httpOnly cookie cannot be read by page scripts. `SameSite=Strict` stops other sites from sending it.

**404 for other workspaces.** The API does not reveal that a record exists in someone else's workspace.

## API

All routes start with `/api`. Everything except register, login, logout and health needs a session.

| Method and path | Purpose |
|---|---|
| `POST /auth/register` | Create a workspace, or join one with an invite code |
| `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Session |
| `POST /auth/invite-code` | Replace the invite code (owner) |
| `GET /runbooks`, `POST /runbooks` | List with health, create |
| `GET /runbooks/:id`, `PUT /runbooks/:id` | Read, save a new version (`baseVersion` required) |
| `DELETE /runbooks/:id` | Archive (owner) |
| `GET /runs?runbook=&before=`, `POST /runs` | List in pages of 20, start |
| `GET /runs/:id`, `GET /runs/:id/events` | Read, live updates |
| `POST /runs/:id/steps/:key` | Record an outcome |
| `POST /runs/:id/end` | Complete or abandon |
| `GET /runs/:id/report` | Markdown report |
| `GET /health` | Service and database status |

Errors always have the same shape:

```json
{ "error": { "code": "CONFLICT", "message": "Ravi already recorded this step.", "requestId": "..." } }
```
