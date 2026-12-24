import mongoose from 'mongoose';
import { pino } from 'pino';
import { createApp } from './app.js';
import { config } from './config.js';

const log = pino();

await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
const server = createApp().listen(config.PORT, (err) => {
  if (err) throw err;
  log.info(`Drillbook API listening on http://localhost:${config.PORT}`);
});

function shutdown(signal) {
  log.info(`${signal} received, shutting down`);
  server.close(async () => {
    await mongoose.disconnect();
    process.exit(0);
  });
  server.closeIdleConnections();
  // Live run streams never finish on their own, so stop waiting for them.
  setTimeout(() => server.closeAllConnections(), 3000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
