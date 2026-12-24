import jwt from 'jsonwebtoken';
import { config, isProduction } from '../config.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { User } from '../models/User.js';

export const SESSION_COOKIE = 'drillbook_session';

const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: isProduction, path: '/' };

export function startSession(res, user) {
  const token = jwt.sign({}, config.JWT_SECRET, {
    subject: String(user._id),
    expiresIn: Math.round(config.SESSION_DAYS * 86_400),
    algorithm: 'HS256',
  });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: config.SESSION_DAYS * 86_400_000 });
}

export const endSession = (res) => res.clearCookie(SESSION_COOKIE, cookieOptions);

export async function requireUser(req, _res, next) {
  let userId;
  try {
    userId = jwt.verify(req.cookies[SESSION_COOKIE], config.JWT_SECRET, { algorithms: ['HS256'] }).sub;
  } catch {
    throw unauthorized();
  }
  // Loaded on every request so role changes and deleted users take effect immediately.
  const user = await User.findById(userId).lean();
  if (!user) throw unauthorized();
  req.user = user;
  next();
}

export function requireOwner(req, _res, next) {
  if (req.user.role !== 'owner') throw forbidden('Only a workspace owner can do this.');
  next();
}
