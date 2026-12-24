import { z } from 'zod';
import { OUTCOMES } from '../../models/Run.js';

export const startRunSchema = z.object({
  runbookId: z.string().regex(/^[a-f\d]{24}$/i, 'Choose a runbook.'),
  kind: z.enum(['drill', 'incident']),
});

export const resolveStepSchema = z
  .object({ outcome: z.enum(OUTCOMES), note: z.string().trim().max(1000).default('') })
  .refine((v) => v.outcome === 'worked' || v.outcome === 'skipped' || v.note.length > 0, {
    message: 'Say what went wrong, so the runbook can be fixed.',
    path: ['note'],
  });

export const endRunSchema = z.object({
  status: z.enum(['completed', 'abandoned']),
  summary: z.string().trim().max(4000).default(''),
});
