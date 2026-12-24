import { z } from 'zod';

const name = z.string().trim().min(1, 'Enter your name.').max(80);
const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.').max(200));
// bcrypt ignores everything after 72 bytes, so longer passwords are rejected, not cut.
const password = z
  .string()
  .min(10, 'Use at least 10 characters for the password.')
  .refine((p) => Buffer.byteLength(p) <= 72, 'Password is too long (72 bytes maximum).');

export const registerSchema = z
  .object({
    name,
    email,
    password,
    workspaceName: z.string().trim().max(80).optional(),
    inviteCode: z.string().trim().max(40).optional(),
  })
  .refine((v) => Boolean(v.workspaceName) !== Boolean(v.inviteCode), {
    message: 'Enter either a new workspace name or an invite code.',
    path: ['workspaceName'],
  });

export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) });
