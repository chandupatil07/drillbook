import { z } from 'zod';

const stepSchema = z.object({
  key: z.string().max(40).optional(), // absent for a step added in this edit
  title: z.string().trim().min(1, 'Every step needs a title.').max(140),
  instruction: z.string().trim().max(4000).default(''),
  command: z.string().trim().max(2000).default(''),
  critical: z.boolean().default(false),
});

const content = {
  title: z.string().trim().min(1, 'Give the runbook a title.').max(140),
  service: z.string().trim().min(1, 'Name the service this runbook is for.').max(60),
  trigger: z.string().trim().max(500).default(''),
  halfLifeDays: z.number().int().min(7).max(365).default(60),
  steps: z.array(stepSchema).min(1, 'Add at least one step.').max(40, 'A runbook can have at most 40 steps.'),
};

export const createRunbookSchema = z.object(content);

export const updateRunbookSchema = z.object({
  ...content,
  baseVersion: z.number().int().positive(),
  changeNote: z.string().trim().max(200).default(''),
});
