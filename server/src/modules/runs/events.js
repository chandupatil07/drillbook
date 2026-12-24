import { EventEmitter } from 'node:events';

// Live updates inside one server process. Running several instances would need
// a shared channel here (Redis pub/sub or MongoDB change streams).
const bus = new EventEmitter();
bus.setMaxListeners(0);

const HEARTBEAT_MS = 25_000;

export const publishRun = (run) => bus.emit(String(run.id), run);

/** Keeps the response open and writes every later change of this run to it. */
export function streamRun(req, res, runId, loadRun) {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();

  const send = (run) => res.write(`data: ${JSON.stringify(run)}\n\n`);
  const heartbeat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  bus.on(runId, send);
  req.on('close', () => {
    clearInterval(heartbeat);
    bus.off(runId, send);
  });

  // Subscribed first, then loaded: a change made in between cannot be missed.
  loadRun().then(send, () => res.end());
}
