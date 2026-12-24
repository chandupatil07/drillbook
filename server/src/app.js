import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { pinoHttp } from 'pino-http';
import { config } from './config.js';
import { requireUser } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { authRouter } from './modules/auth/routes.js';
import { runbookRouter } from './modules/runbooks/routes.js';
import { runRouter } from './modules/runs/routes.js';

const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));

export function createApp() {
  const app = express();
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(
    pinoHttp({
      level: config.NODE_ENV === 'test' ? 'silent' : 'info',
      genReqId: () => randomUUID(),
      redact: ['req.headers.cookie', 'res.headers["set-cookie"]'],
    }),
  );
  app.use(helmet());
  app.use(express.json({ limit: '300kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    const databaseUp = mongoose.connection.readyState === 1;
    res.status(databaseUp ? 200 : 503).json({ status: databaseUp ? 'ok' : 'database unavailable' });
  });
  app.use('/api/auth', authRouter);
  app.use('/api/runbooks', requireUser, runbookRouter);
  app.use('/api/runs', requireUser, runRouter);
  app.use('/api', notFoundHandler);

  // After `npm run build`, this server also serves the React app from the same origin.
  if (existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*path}', (_req, res) => res.sendFile('index.html', { root: clientDist }));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
