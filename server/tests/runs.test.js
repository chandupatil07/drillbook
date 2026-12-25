import http from 'node:http';
import { beforeAll, describe, expect, it } from 'vitest';
import { sampleRunbook, signUp, useTestApp } from './helpers.js';

const app = useTestApp('runs');
let owner;
let member;
let outsider;

beforeAll(async () => {
  owner = await signUp(app);
  member = await signUp(app, { inviteCode: owner.session.workspace.inviteCode });
  outsider = await signUp(app, { workspaceName: 'Other' });
});

async function begin(kind = 'drill') {
  const book = (await owner.agent.post('/api/runbooks').send(sampleRunbook)).body;
  const run = (await owner.agent.post('/api/runs').send({ runbookId: book.id, kind })).body;
  const resolve = (user, index, body) => user.agent.post(`/api/runs/${run.id}/steps/${run.steps[index].key}`).send(body);
  const end = (body) => owner.agent.post(`/api/runs/${run.id}/end`).send(body);
  const health = async () => (await owner.agent.get(`/api/runbooks/${book.id}`)).body.health;
  return { book, run, resolve, end, health };
}

describe('runs', () => {
  it('raises confidence when a drill succeeds', async () => {
    const { resolve, end, health } = await begin();
    expect((await health()).status).toBe('untested');
    await resolve(owner, 0, { outcome: 'worked' });
    await resolve(member, 1, { outcome: 'worked' });
    expect((await end({ status: 'completed' })).body.status).toBe('completed');
    expect(await health()).toMatchObject({ status: 'ready', score: 74, openIssues: 0 });
  });

  it('needs a note for a failure, then lists it until the step is rewritten', async () => {
    const { book, resolve, health } = await begin();
    expect((await resolve(owner, 0, { outcome: 'failed' })).status).toBe(400);
    await resolve(owner, 0, { outcome: 'failed', note: 'Command was renamed' });
    expect((await health()).steps[0].openIssue.note).toBe('Command was renamed');

    const steps = [{ ...book.steps[0], command: 'ops lock' }, book.steps[1]];
    await owner.agent.put(`/api/runbooks/${book.id}`).send({ ...sampleRunbook, steps, baseVersion: 1 });
    expect(await health()).toMatchObject({ openIssues: 0, status: 'untested' });
  });

  it('records a step once when two responders act together', async () => {
    const { run, resolve } = await begin('incident');
    const results = await Promise.all([
      resolve(owner, 0, { outcome: 'worked' }),
      resolve(member, 0, { outcome: 'failed', note: 'x' }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const winner = results.find((r) => r.status === 200).body.steps[0];
    const stored = (await owner.agent.get(`/api/runs/${run.id}`)).body.steps[0];
    expect(stored).toEqual(winner);
  });

  it('will not complete with a critical step pending, but can be abandoned', async () => {
    const { resolve, end } = await begin();
    expect((await end({ status: 'completed' })).status).toBe(409);
    expect((await end({ status: 'abandoned' })).status).toBe(200);
    expect((await resolve(owner, 0, { outcome: 'worked' })).status).toBe(409);
  });

  it('keeps the original steps when the runbook changes mid-run', async () => {
    const { book, run } = await begin();
    await owner.agent.put(`/api/runbooks/${book.id}`).send({ ...sampleRunbook, steps: [{ title: 'Changed' }], baseVersion: 1 });
    const after = (await owner.agent.get(`/api/runs/${run.id}`)).body;
    expect(after.steps.map((s) => s.title)).toEqual(['Freeze writes', 'Tell support']);
  });

  it('tells the next run how each step went last time', async () => {
    const { book, resolve } = await begin();
    await resolve(owner, 0, { outcome: 'failed', note: 'Command was renamed' });
    await resolve(member, 1, { outcome: 'workaround', note: 'Phoned them instead' });

    const next = (await owner.agent.post('/api/runs').send({ runbookId: book.id, kind: 'incident' })).body;
    const current = (await owner.agent.get(`/api/runbooks/${next.runbook}`)).body;
    const identity = ({ key, fingerprint }) => ({ key, fingerprint });
    expect(next.steps.map(identity)).toEqual(current.steps.map(identity));
    expect(current.health.steps).toMatchObject([
      { key: next.steps[0].key, openIssue: { outcome: 'failed', note: 'Command was renamed' } },
      { key: next.steps[1].key, openIssue: { outcome: 'workaround', note: 'Phoned them instead' } },
    ]);
  });

  it('shows by fingerprint which steps were reworded during a run', async () => {
    const { book, run } = await begin();
    const steps = [{ ...book.steps[0], command: 'ops lock' }, book.steps[1]];
    const edit = await owner.agent.put(`/api/runbooks/${book.id}`).send({ ...sampleRunbook, steps, baseVersion: 1 });
    expect(edit.status).toBe(200);

    const active = (await owner.agent.get(`/api/runs/${run.id}`)).body;
    const current = (await owner.agent.get(`/api/runbooks/${book.id}`)).body;
    expect(active.status).toBe('active');
    expect(current.steps.map((s) => s.key)).toEqual(active.steps.map((s) => s.key));
    expect(current.steps[0].fingerprint).not.toBe(active.steps[0].fingerprint);
    expect(current.steps[1].fingerprint).toBe(active.steps[1].fingerprint);
  });

  it('is invisible to other workspaces', async () => {
    const { run, resolve } = await begin();
    for (const path of ['', '/events', '/report']) {
      expect((await outsider.agent.get(`/api/runs/${run.id}${path}`)).status).toBe(404);
    }
    expect((await resolve(outsider, 0, { outcome: 'worked' })).status).toBe(404);
  });

  it('pages through runs without repeats', async () => {
    const { book } = await begin();
    for (let i = 0; i < 22; i += 1) await owner.agent.post('/api/runs').send({ runbookId: book.id, kind: 'drill' });
    const first = (await owner.agent.get(`/api/runs?runbook=${book.id}`)).body;
    const second = (await owner.agent.get(`/api/runs?runbook=${book.id}&before=${first.nextCursor}`)).body;
    expect([first.items.length, second.items.length, second.nextCursor]).toEqual([20, 3, null]);
    expect(new Set([...first.items, ...second.items].map((r) => r.id)).size).toBe(23);
  });

  it('writes a Markdown report', async () => {
    const { run, resolve } = await begin('incident');
    await resolve(owner, 0, { outcome: 'workaround', note: 'Used a | b' });
    const res = await owner.agent.get(`/api/runs/${run.id}/report`);
    expect(res.text).toContain('# Incident: Restore the primary database');
    expect(res.text).toContain('Used a \\| b');
  });

  it('streams a change to someone else watching', async () => {
    const { run, resolve } = await begin('incident');
    const cookie = (await member.agent.post('/api/auth/login').send({ email: member.session.user.email, password: 'correct-horse' })).headers['set-cookie'][0].split(';')[0];
    const server = app.listen(0);
    const messages = [];
    try {
      await new Promise((done, fail) => {
        const req = http.get({ port: server.address().port, path: `/api/runs/${run.id}/events`, headers: { cookie } }, (res) => {
          res.setEncoding('utf8').on('data', async (chunk) => {
            messages.push(JSON.parse(chunk.replace('data: ', '')));
            if (messages.length === 1) await resolve(owner, 0, { outcome: 'worked' });
            else { req.destroy(); done(); }
          });
        });
        req.on('error', (e) => messages.length < 2 && fail(e));
      });
    } finally {
      server.closeAllConnections();
      server.close();
    }
    expect(messages.map((m) => m.steps[0].outcome)).toEqual(['pending', 'worked']);
  });
});
