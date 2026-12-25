# Code0 activity log

One entry per development activity done with the Code0 VS Code extension.

| # | Activity | How Code0 helped | What I verified myself | Outcome |
|---|---|---|---|---|
| 1 | Warn during a run when a step had problems last time | Wrote the change in `RunPage.jsx`, matching steps by key and fingerprint, and added two API tests in `runs.test.js` | Started a drill on "Fail over the primary database" as Asha, opened step 3 and saw "Failed last time: pg_promote() was refused...". Then abandoned the drill | Working. [Screenshot](screenshots/warning.png). The warning itself has no automated test, because the client has no test runner |
