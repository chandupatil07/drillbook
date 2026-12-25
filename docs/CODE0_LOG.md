# Code0 activity log

One entry per development activity done with the Code0 VS Code extension.

| # | Activity | How Code0 helped | What I verified myself | Outcome |
|---|---|---|---|---|
| 1 | Warn during a run when a step had problems last time | Wrote the change in `RunPage.jsx`, matching steps by key and fingerprint, and added two API tests in `runs.test.js` | Started a drill on "Fail over the primary database" as Asha, opened step 3 and saw "Failed last time: pg_promote() was refused...". Then abandoned the drill | Working. [Screenshot](screenshots/warning.png). The warning itself has no automated test, because the client has no test runner |
| 2 | Test the Markdown report | Wrote seven tests in `report.test.js`: finished and active runs, notes containing a vertical bar, runs without notes, and minute rounding | Ran `npm test`: 43 of 43 passed | Added. No bug was found in the report code |
| 3 | Understand how simultaneous step results are handled | Explained `resolveStep` and what would go wrong with a find followed by a save | Ran `npm test`, which includes a test where two people record the same step at once and only one is accepted | No code change needed |
