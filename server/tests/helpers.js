import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll } from 'vitest';
import { createApp } from '../src/app.js';

const base = process.env.TEST_MONGO_URI ?? 'mongodb://127.0.0.1:27017';

/** Each test file gets its own throwaway database, so files can run in parallel. */
export function useTestApp(name) {
  const app = createApp();
  beforeAll(async () => {
    await mongoose.connect(base, { dbName: `drillbook_test_${name}`, serverSelectionTimeoutMS: 5000 });
    await mongoose.connection.dropDatabase();
    await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  return app;
}

let counter = 0;

/** Registers a user and returns an agent that keeps their session cookie. */
export async function signUp(app, extra = { workspaceName: 'Acme' }) {
  counter += 1;
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .send({ name: `User ${counter}`, email: `user${counter}@example.com`, password: 'correct-horse', ...extra });
  if (res.status !== 201) throw new Error(`sign up failed: ${res.text}`);
  return { agent, session: res.body };
}

export const sampleRunbook = {
  title: 'Restore the primary database',
  service: 'postgres',
  trigger: 'Primary is unreachable',
  halfLifeDays: 60,
  steps: [
    { title: 'Freeze writes', instruction: 'Enable maintenance mode', command: 'ops freeze', critical: true },
    { title: 'Tell support', instruction: 'Post in #support', command: '', critical: false },
  ],
};
