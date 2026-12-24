import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { config } from '../../config.js';
import { AppError } from '../../lib/errors.js';
import { endSession, requireOwner, requireUser, startSession } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { loginSchema, registerSchema } from './schemas.js';
import * as auth from './service.js';

export const authRouter = Router();

const limitAttempts = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => config.NODE_ENV === 'test',
  handler: () => {
    throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Try again in 15 minutes.');
  },
});

authRouter.post('/register', limitAttempts, validateBody(registerSchema), async (req, res) => {
  const user = await auth.register(req.body);
  startSession(res, user);
  res.status(201).json(await auth.describeSession(user));
});

authRouter.post('/login', limitAttempts, validateBody(loginSchema), async (req, res) => {
  const user = await auth.login(req.body);
  startSession(res, user);
  res.json(await auth.describeSession(user));
});

authRouter.post('/logout', (_req, res) => {
  endSession(res);
  res.status(204).end();
});

authRouter.get('/me', requireUser, async (req, res) => {
  res.json(await auth.describeSession(req.user));
});

authRouter.post('/invite-code', requireUser, requireOwner, async (req, res) => {
  await auth.rotateInviteCode(req.user.workspace);
  res.json(await auth.describeSession(req.user));
});
