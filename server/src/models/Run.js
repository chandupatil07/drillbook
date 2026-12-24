import mongoose from 'mongoose';

const { ObjectId } = mongoose.Types;

export const OUTCOMES = ['worked', 'workaround', 'failed', 'skipped'];

const runStepSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    title: { type: String, required: true },
    instruction: String,
    command: String,
    critical: Boolean,
    fingerprint: { type: String, required: true },
    outcome: { type: String, enum: ['pending', ...OUTCOMES], default: 'pending' },
    note: { type: String, default: '' },
    resolvedByName: String,
    resolvedAt: Date,
  },
  { _id: false },
);

// A run copies the steps it started with, so later edits never rewrite history.
const runSchema = new mongoose.Schema(
  {
    workspace: { type: ObjectId, ref: 'Workspace', required: true },
    runbook: { type: ObjectId, ref: 'Runbook', required: true },
    runbookTitle: { type: String, required: true },
    runbookVersion: { type: Number, required: true },
    service: { type: String, required: true },
    kind: { type: String, enum: ['drill', 'incident'], required: true },
    status: { type: String, enum: ['active', 'completed', 'abandoned'], default: 'active' },
    steps: [runStepSchema],
    summary: { type: String, default: '' },
    startedByName: { type: String, required: true },
    startedAt: { type: Date, required: true },
    endedAt: Date,
  },
  { timestamps: true },
);

runSchema.index({ workspace: 1, _id: -1 });
runSchema.index({ runbook: 1, startedAt: -1 });

export const Run = mongoose.model('Run', runSchema);
