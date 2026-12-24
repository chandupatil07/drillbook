import mongoose from 'mongoose';
import { badRequest, notFound } from '../lib/errors.js';

/** Validates and replaces req.body with the parsed value (unknown keys are dropped). */
export const validateBody = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw badRequest(fields[0].message, fields);
  }
  req.body = result.data;
  next();
};

/** For router.param(): a malformed id can never match, so answer 404 before querying. */
export const checkId = (what) => (_req, _res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) throw notFound(what);
  next();
};
