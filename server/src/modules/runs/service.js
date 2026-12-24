import { conflict, notFound } from '../../lib/errors.js';
import { Run } from '../../models/Run.js';
import { Runbook } from '../../models/Runbook.js';
import { publishRun } from './events.js';

const PAGE_SIZE = 20;

function present(run) {
  const { _id, workspace: _workspace, __v, createdAt: _createdAt, ...rest } = run;
  return { id: _id, ...rest };
}

function presentAndPublish(run) {
  const result = present(run);
  publishRun(result);
  return result;
}

export async function startRun(user, { runbookId, kind }) {
  const runbook = await Runbook.findOne({ _id: runbookId, workspace: user.workspace, archivedAt: null }).lean();
  if (!runbook) throw notFound('Runbook');
  const run = await Run.create({
    workspace: user.workspace,
    runbook: runbook._id,
    runbookTitle: runbook.title,
    runbookVersion: runbook.version,
    service: runbook.service,
    kind,
    steps: runbook.steps,
    startedByName: user.name,
    startedAt: new Date(),
  });
  return present(run.toObject());
}

/** Newest first. `before` is the id of the last run already shown. */
export async function listRuns(workspace, { runbook, before }) {
  const filter = { workspace };
  if (runbook) filter.runbook = runbook;
  if (before) filter._id = { $lt: before };
  const runs = await Run.find(filter)
    .sort({ _id: -1 })
    .limit(PAGE_SIZE + 1) // one extra tells us whether there is another page
    .select('runbook runbookTitle runbookVersion service kind status startedAt endedAt startedByName steps.outcome')
    .lean();
  const items = runs.slice(0, PAGE_SIZE).map(present);
  return { items, nextCursor: runs.length > PAGE_SIZE ? items.at(-1).id : null };
}

export async function getRun(workspace, id) {
  const run = await Run.findOne({ _id: id, workspace }).lean();
  if (!run) throw notFound('Run');
  return present(run);
}

export async function resolveStep(user, id, key, { outcome, note }) {
  // The filter and the write are one atomic operation. If two responders press a
  // button at the same moment, only the first still finds the step pending.
  const run = await Run.findOneAndUpdate(
    { _id: id, workspace: user.workspace, status: 'active', steps: { $elemMatch: { key, outcome: 'pending' } } },
    {
      $set: {
        'steps.$.outcome': outcome,
        'steps.$.note': note,
        'steps.$.resolvedByName': user.name,
        'steps.$.resolvedAt': new Date(),
      },
    },
    { returnDocument: 'after' },
  ).lean();
  if (run) return presentAndPublish(run);

  // Nothing matched: work out why, so the message is useful.
  const existing = await getRun(user.workspace, id);
  if (existing.status !== 'active') throw conflict('This run has already ended.');
  const step = existing.steps.find((s) => s.key === key);
  if (!step) throw notFound('Step');
  throw conflict(`${step.resolvedByName} already recorded this step.`);
}

export async function endRun(user, id, { status, summary }) {
  const filter = { _id: id, workspace: user.workspace, status: 'active' };
  // A completed run must not hide a critical step that nobody looked at.
  if (status === 'completed') filter.steps = { $not: { $elemMatch: { critical: true, outcome: 'pending' } } };

  const run = await Run.findOneAndUpdate(
    filter,
    { $set: { status, summary, endedAt: new Date() } },
    { returnDocument: 'after' },
  ).lean();
  if (run) return presentAndPublish(run);

  const existing = await getRun(user.workspace, id);
  if (existing.status !== 'active') throw conflict('This run has already ended.');
  throw conflict('Record an outcome for every critical step first, or abandon the run.');
}
