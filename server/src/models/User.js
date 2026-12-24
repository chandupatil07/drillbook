import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    workspace: { type: mongoose.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    role: { type: String, enum: ['owner', 'member'], required: true },
  },
  { timestamps: true },
);

export const User = mongoose.model('User', userSchema);
