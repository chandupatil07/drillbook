/**
 * Fills a demo workspace with made-up runbooks and run history.
 * Safe to repeat: it only ever replaces the workspace owned by the demo account.
 */
import mongoose from 'mongoose';
import { config, isProduction } from '../src/config.js';
import { Run } from '../src/models/Run.js';
import { Runbook } from '../src/models/Runbook.js';
import { User } from '../src/models/User.js';
import { Workspace } from '../src/models/Workspace.js';
import { register } from '../src/modules/auth/service.js';
import { createRunbook } from '../src/modules/runbooks/service.js';

const OWNER = { name: 'Asha Demo', email: 'asha@drillbook.example', password: 'drillbook-demo' };
const MEMBER = { name: 'Ravi Demo', email: 'ravi@drillbook.example', password: 'drillbook-demo' };

const step = (title, instruction, command = '', critical = false) => ({ title, instruction, command, critical });

// history entries: [days ago, kind, one letter per step] w=worked, a=workaround, f=failed, s=skipped
const BOOKS = [
  {
    title: 'Fail over the primary database', service: 'postgres', halfLifeDays: 45,
    trigger: 'The primary has been unreachable for more than 2 minutes',
    steps: [
      step('Confirm the primary is really down', 'Check from two different networks. A failed dashboard is not a failed database.', 'pg_isready -h db-primary.internal -p 5432', true),
      step('Stop writes from the app', 'Turn on maintenance mode so no request is half-written during the switch.', 'kubectl set env deploy/api MAINTENANCE=1', true),
      step('Promote the replica', 'Run on the replica host. Wait until it reports that it is no longer in recovery.', 'psql -h db-replica.internal -c "SELECT pg_promote();"', true),
      step('Point the app at the new primary', 'Update the connection secret, then restart the API.', 'kubectl rollout restart deploy/api'),
      step('Tell support what happened', 'Post the start time and the expected recovery time in #support.'),
    ],
    history: [[96, 'drill', 'wwwww'], [41, 'incident', 'wwaww'], [12, 'drill', 'wwfsw']],
    notes: { a: 'Replica was 40 seconds behind, had to wait before promoting.', f: 'pg_promote() was refused: the deploy user lost that permission in the last upgrade.' },
  },
  {
    title: 'Roll back a bad release', service: 'api', halfLifeDays: 60,
    trigger: 'Error rate doubles within 10 minutes of a deploy',
    steps: [
      step('Find the last good release', 'Note the revision number that was live before the errors began.', 'kubectl rollout history deploy/api', true),
      step('Undo the rollout', 'This keeps the current pods until the old ones are healthy.', 'kubectl rollout undo deploy/api', true),
      step('Check error rate for five minutes', 'It should return to the level before the deploy.'),
    ],
    history: [[50, 'incident', 'www'], [21, 'drill', 'www'], [4, 'incident', 'www']],
  },
  {
    title: 'Renew an expired TLS certificate', service: 'edge-proxy', halfLifeDays: 90,
    trigger: 'Browsers show a certificate warning',
    steps: [
      step('Check the expiry date', 'Confirm that expiry is the real cause.', 'openssl s_client -connect example.com:443 </dev/null | openssl x509 -noout -dates', true),
      step('Force a renewal', 'Run on the proxy host.', 'certbot renew --force-renewal --cert-name example.com', true),
      step('Reload the proxy', 'Reload, do not restart, so open connections survive.', 'nginx -t && nginx -s reload', true),
    ],
    history: [[150, 'drill', 'www'], [118, 'incident', 'www']],
  },
  {
    title: 'Drain a stuck job queue', service: 'workers', halfLifeDays: 30,
    trigger: 'Queue depth stays above 10,000 for 15 minutes',
    steps: [
      step('Pause new jobs', 'Stop producers first, or the queue refills while you drain it.', 'kubectl scale deploy/scheduler --replicas=0', true),
      step('Find the poison message', 'Look for one job id that repeats in the error log.', 'kubectl logs deploy/worker --since=15m | grep "job failed"'),
      step('Add workers', 'Scale up until depth starts to fall, then resume the scheduler.', 'kubectl scale deploy/worker --replicas=12', true),
    ],
    history: [[33, 'drill', 'waw'], [9, 'drill', 'www']],
    notes: { a: 'Log format changed, had to search for "attempt failed" instead.' },
  },
  {
    title: 'Restore files from backup', service: 'object-storage', halfLifeDays: 60,
    trigger: 'A customer reports missing uploads',
    steps: [
      step('Find the newest clean snapshot', 'It must be older than the first report.', 'restic snapshots --tag uploads', true),
      step('Restore into a temporary bucket', 'Never restore straight over live data.', 'restic restore latest --tag uploads --target /mnt/restore', true),
    ],
    history: [],
  },
];

const OUTCOMES = { w: 'worked', a: 'workaround', f: 'failed', s: 'skipped' };

if (isProduction) throw new Error('Refusing to seed demo accounts in production.');
await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 5000 });

const previous = await User.findOne({ email: OWNER.email });
if (previous) {
  const { workspace } = previous;
  await Promise.all([Run, Runbook, User].map((Model) => Model.deleteMany({ workspace })));
  await Workspace.deleteOne({ _id: workspace });
}

const owner = await register({ ...OWNER, workspaceName: 'Northwind Platform' });
const { inviteCode } = await Workspace.findById(owner.workspace);
const member = await register({ ...MEMBER, inviteCode });

const runs = [];
for (const { history, notes = {}, ...content } of BOOKS) {
  const book = await createRunbook(owner, { ...content, steps: content.steps });
  history.forEach(([daysAgo, kind, letters], n) => {
    const startedAt = new Date(Date.now() - daysAgo * 86_400_000);
    const after = (minutes) => new Date(startedAt.getTime() + minutes * 60_000);
    const person = n % 2 ? member : owner;
    runs.push({
      workspace: owner.workspace, runbook: book.id, runbookTitle: book.title, runbookVersion: 1, service: book.service, kind,
      status: 'completed', startedByName: person.name, startedAt, endedAt: after(letters.length * 4 + 2),
      steps: book.steps.map((s, i) => ({
        ...s, outcome: OUTCOMES[letters[i]], note: notes[letters[i]] ?? '', resolvedByName: person.name, resolvedAt: after((i + 1) * 4),
      })),
    });
  });
  const firstUse = Math.max(0, ...history.map(([days]) => days));
  await Runbook.updateOne({ _id: book.id }, { savedAt: new Date(Date.now() - (firstUse + 1) * 86_400_000) });
}
runs.sort((a, b) => a.startedAt - b.startedAt);
await Run.insertMany(runs);

console.log(`Demo data ready. Sign in as ${OWNER.email} or ${MEMBER.email}, password: ${OWNER.password}`);
await mongoose.disconnect();
