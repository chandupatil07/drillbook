import { randomUUID } from 'node:crypto';
import { assessRunbook } from '../../domain/confidence.js';
import { fingerprintStep } from '../../domain/fingerprint.js';
import { conflict, notFound } from '../../lib/errors.js';
import { Run } from '../../models/Run.js';
import { Runbook } from '../../models/Runbook.js';

const HISTORY_LIMIT = 50;
const EVIDENCE_WINDOW_DAYS = 730;

/** Gives new steps a key and fingerprints every step. Unknown or repeated keys are replaced. */
function prepareSteps(steps, knownKeys = new Set()) {
  const available = new Set(knownKeys);
  return steps.map((step) => ({
    ...step,
    key: available.delete(step.key) ? step.key : randomUUID(),
    fingerprint: fingerprintStep(step),
  }));
}

/** All step outcomes for the given runbooks, in one query, grouped by runbook id. */
async function loadEvidence(runbookIds) {
  const since = new Date(Date.now() - EVIDENCE_WINDOW_DAYS * 86_400_000);
  const rows = await Run.aggregate([
    { $match: { runbook: { $in: runbookIds }, startedAt: { $gte: since } } },
    { $unwind: '$steps' },
    { $match: { 'steps.outcome': { $in: ['worked', 'workaround', 'failed'] } } },
    {
      $project: {
        _id: 0,
        runbook: 1,
        kind: 1,
        fingerprint: '$steps.fingerprint',
        outcome: '$steps.outcome',
        note: '$steps.note',
        at: '$steps.resolvedAt',
      },
    },
  ]);
  return Map.groupBy(rows, (row) => String(row.runbook));
}

const assess = (runbook, evidence) =>
  assessRunbook({ steps: runbook.steps, evidence: evidence ?? [], halfLifeDays: runbook.halfLifeDays });

export async function listRunbooks(workspace) {
  const runbooks = await Runbook.find({ workspace, archivedAt: null }).lean();
  const evidence = await loadEvidence(runbooks.map((r) => r._id));
  return runbooks
    .map((r) => {
      const { score, status, daysUntilStale, openIssues, forecast } = assess(r, evidence.get(String(r._id)));
      return {
        id: r._id,
        title: r.title,
        service: r.service,
        version: r.version,
        stepCount: r.steps.length,
        health: { score, status, daysUntilStale, openIssues, forecast },
      };
    })
    .sort((a, b) => a.health.score - b.health.score || a.title.localeCompare(b.title)); // worst first
}

export async function getRunbook(workspace, id) {
  const runbook = await Runbook.findOne({ _id: id, workspace }).select('+history').lean();
  if (!runbook) throw notFound('Runbook');
  const evidence = await loadEvidence([runbook._id]);
  const { _id, workspace: _workspace, __v, history, ...rest } = runbook;
  return {
    id: _id,
    ...rest,
    history: history.toReversed(),
    health: assess(runbook, evidence.get(String(_id))),
  };
}

export async function createRunbook(user, input) {
  const runbook = await Runbook.create({
    ...input,
    steps: prepareSteps(input.steps),
    workspace: user.workspace,
    savedByName: user.name,
    savedAt: new Date(),
    changeNote: 'First version',
  });
  return getRunbook(user.workspace, runbook._id);
}

export async function updateRunbook(user, id, { baseVersion, ...input }) {
  const filter = { _id: id, workspace: user.workspace, archivedAt: null };
  const current = await Runbook.findOne(filter).lean();
  if (!current) throw notFound('Runbook');

  const steps = prepareSteps(input.steps, new Set(current.steps.map((s) => s.key)));
  const { version, title, steps: oldSteps, changeNote, savedByName, savedAt } = current;

  // Matching on the version makes this a compare-and-set: if someone saved after
  // this editor opened the page, nothing matches and nobody's work is overwritten.
  const updated = await Runbook.findOneAndUpdate(
    { ...filter, version: baseVersion },
    {
      $set: { ...input, steps, version: baseVersion + 1, savedByName: user.name, savedAt: new Date() },
      $push: {
        history: {
          $each: [{ version, title, steps: oldSteps, changeNote, savedByName, savedAt }],
          $slice: -HISTORY_LIMIT,
        },
      },
    },
    { returnDocument: 'after' },
  );
  if (!updated) {
    throw conflict(`${current.savedByName} saved version ${current.version} while you were editing.`, {
      currentVersion: current.version,
    });
  }
  return getRunbook(user.workspace, id);
}

export async function archiveRunbook(workspace, id) {
  const result = await Runbook.updateOne({ _id: id, workspace, archivedAt: null }, { archivedAt: new Date() });
  if (result.matchedCount === 0) throw notFound('Runbook');
}

