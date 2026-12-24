import { Router } from 'express';
import { requireOwner } from '../../middleware/auth.js';
import { checkId, validateBody } from '../../middleware/validate.js';
import { createRunbookSchema, updateRunbookSchema } from './schemas.js';
import * as runbooks from './service.js';

export const runbookRouter = Router();

runbookRouter.param('id', checkId('Runbook'));

runbookRouter.get('/', async (req, res) => {
  res.json({ items: await runbooks.listRunbooks(req.user.workspace) });
});

runbookRouter.post('/', validateBody(createRunbookSchema), async (req, res) => {
  res.status(201).json(await runbooks.createRunbook(req.user, req.body));
});

runbookRouter.get('/:id', async (req, res) => {
  res.json(await runbooks.getRunbook(req.user.workspace, req.params.id));
});

runbookRouter.put('/:id', validateBody(updateRunbookSchema), async (req, res) => {
  res.json(await runbooks.updateRunbook(req.user, req.params.id, req.body));
});

runbookRouter.delete('/:id', requireOwner, async (req, res) => {
  await runbooks.archiveRunbook(req.user.workspace, req.params.id);
  res.status(204).end();
});
