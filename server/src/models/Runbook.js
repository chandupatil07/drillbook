import mongoose from 'mongoose';

const { ObjectId } = mongoose.Types;

const stepSchema = new mongoose.Schema(
  {
    key: { type: String, required: true }, // stable across versions
    title: { type: String, required: true },
    instruction: { type: String, default: '' },
    command: { type: String, default: '' },
    critical: { type: Boolean, default: false },
    fingerprint: { type: String, required: true },
  },
  { _id: false },
);

const versionSchema = new mongoose.Schema(
  { version: Number, title: String, steps: [stepSchema], changeNote: String, savedByName: String, savedAt: Date },
  { _id: false },
);

const runbookSchema = new mongoose.Schema(
  {
    workspace: { type: ObjectId, ref: 'Workspace', required: true },
    title: { type: String, required: true },
    service: { type: String, required: true },
    trigger: { type: String, default: '' },
    halfLifeDays: { type: Number, required: true },
    steps: [stepSchema],
    version: { type: Number, default: 1 },
    changeNote: { type: String, default: '' },
    savedByName: String,
    savedAt: Date,
    // Older versions live inside the document, so saving an edit is one atomic write.
    history: { type: [versionSchema], select: false },
    archivedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

runbookSchema.index({ workspace: 1, archivedAt: 1 });

export const Runbook = mongoose.model('Runbook', runbookSchema);
