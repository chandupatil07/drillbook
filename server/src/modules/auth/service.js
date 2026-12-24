import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { badRequest, conflict, unauthorized } from '../../lib/errors.js';
import { User } from '../../models/User.js';
import { Workspace } from '../../models/Workspace.js';

const HASH_ROUNDS = 11;
// Compared against when the email is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('no-such-user', HASH_ROUNDS);

const newInviteCode = () => randomBytes(9).toString('base64url');

export async function register({ name, email, password, workspaceName, inviteCode }) {
  if (await User.exists({ email })) throw conflict('An account with this email already exists.');

  const passwordHash = await bcrypt.hash(password, HASH_ROUNDS);
  const joining = inviteCode ? await Workspace.findOne({ inviteCode }) : null;
  if (inviteCode && !joining) throw badRequest('That invite code is not valid.');

  const workspace = joining ?? (await Workspace.create({ name: workspaceName, inviteCode: newInviteCode() }));
  try {
    return await User.create({ name, email, passwordHash, workspace: workspace._id, role: joining ? 'member' : 'owner' });
  } catch (err) {
    if (!joining) await Workspace.deleteOne({ _id: workspace._id }); // do not leave an empty workspace behind
    // Two sign-ups at the same moment: the unique index has the final say.
    if (err.code === 11000) throw conflict('An account with this email already exists.');
    throw err;
  }
}

export async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !matches) throw unauthorized('Email or password is incorrect.');
  return user;
}

export async function describeSession(user) {
  const [workspace, members] = await Promise.all([
    Workspace.findById(user.workspace).lean(),
    User.find({ workspace: user.workspace }).select('name email role').sort('name').lean(),
  ]);
  return {
    user: { id: user._id, name: user.name, email: user.email, role: user.role },
    workspace: {
      id: workspace._id,
      name: workspace.name,
      inviteCode: user.role === 'owner' ? workspace.inviteCode : undefined,
      members: members.map((m) => ({ id: m._id, name: m.name, email: m.email, role: m.role })),
    },
  };
}

export const rotateInviteCode = (workspaceId) =>
  Workspace.updateOne({ _id: workspaceId }, { inviteCode: newInviteCode() });
