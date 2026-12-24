import { Router } from 'express';
import mongoose from 'mongoose';
import { runToMarkdown } from '../../domain/report.js';
import { badRequest } from '../../lib/errors.js';
import { checkId, validateBody } from '../../middleware/validate.js';
import { streamRun } from './events.js';
import { endRunSchema, resolveStepSchema, startRunSchema } from './schemas.js';
import * as runs from './service.js';

export const runRouter = Router();

runRouter.param('id', checkId('Run'));

runRouter.get('/', async (req, res) => {
  const { runbook, before } = req.query;
  for (const id of [runbook, before]) {
    if (id !== undefined && (typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id))) {
      throw badRequest('Filters must be valid ids.');
    }
  }
  res.json(await runs.listRuns(req.user.workspace, { runbook, before }));
});

runRouter.post('/', validateBody(startRunSchema), async (req, res) => {
  res.status(201).json(await runs.startRun(req.user, req.body));
});

runRouter.get('/:id', async (req, res) => {
  res.json(await runs.getRun(req.user.workspace, req.params.id));
});

runRouter.get('/:id/events', async (req, res) => {
  const load = () => runs.getRun(req.user.workspace, req.params.id);
  await load(); // answers 404 before the stream opens
  streamRun(req, res, req.params.id, load);
});

runRouter.get('/:id/report', async (req, res) => {
  const run = await runs.getRun(req.user.workspace, req.params.id);
  res.type('text/markdown').send(runToMarkdown(run));
});

runRouter.post('/:id/steps/:key', validateBody(resolveStepSchema), async (req, res) => {
  res.json(await runs.resolveStep(req.user, req.params.id, req.params.key, req.body));
});

runRouter.post('/:id/end', validateBody(endRunSchema), async (req, res) => {
  res.json(await runs.endRun(req.user, req.params.id, req.body));
});
