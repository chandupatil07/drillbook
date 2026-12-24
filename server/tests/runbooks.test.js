import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { sampleRunbook, signUp, useTestApp } from './helpers.js';

const app = useTestApp('runbooks');
let owner;
let member;
let outsider;

beforeAll(async () => {
  owner = await signUp(app);
  member = await signUp(app, { inviteCode: owner.session.workspace.inviteCode });
  outsider = await signUp(app, { workspaceName: 'Other' });
});

const create = async () => (await owner.agent.post('/api/runbooks').send(sampleRunbook)).body;

describe('runbooks', () => {
  it('requires a session', async () => {
    expect((await request(app).get('/api/runbooks')).status).toBe(401);
  });

  it('creates and lists a runbook as untested', async () => {
    const book = await create();
    expect(book).toMatchObject({ version: 1, health: { status: 'untested' } });
    const list = await member.agent.get('/api/runbooks');
    expect(list.body.items.map((r) => r.id)).toContain(book.id);
  });

  it('names the invalid field', async () => {
    const res = await owner.agent.post('/api/runbooks').send({ ...sampleRunbook, steps: [{ title: '' }] });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].path).toBe('steps.0.title');
  });

  it('hides runbooks from other workspaces', async () => {
    const book = await create();
    const update = { ...sampleRunbook, baseVersion: 1 };
    expect((await outsider.agent.get(`/api/runbooks/${book.id}`)).status).toBe(404);
    expect((await outsider.agent.put(`/api/runbooks/${book.id}`).send(update)).status).toBe(404);
    expect((await outsider.agent.delete(`/api/runbooks/${book.id}`)).status).toBe(404);
    expect((await outsider.agent.post('/api/runs').send({ runbookId: book.id, kind: 'drill' })).status).toBe(404);
  });

  it('keeps history and step keys across versions', async () => {
    const book = await create();
    const steps = [{ ...book.steps[0], command: 'ops freeze --all' }, { title: 'New step' }];
    const res = await member.agent.put(`/api/runbooks/${book.id}`).send({ ...sampleRunbook, steps, baseVersion: 1, changeNote: 'New flag' });
    expect(res.body.version).toBe(2);
    expect(res.body.steps[0].key).toBe(book.steps[0].key);
    expect(res.body.steps[0].fingerprint).not.toBe(book.steps[0].fingerprint);
    expect(res.body.history[0]).toMatchObject({ version: 1, steps: [{ command: 'ops freeze' }, {}] });
  });

  it('lets exactly one of two simultaneous edits win', async () => {
    const book = await create();
    const edit = (user, title) => user.agent.put(`/api/runbooks/${book.id}`).send({ ...sampleRunbook, title, baseVersion: 1 });
    const results = await Promise.all([edit(owner, 'Mine'), edit(member, 'Yours')]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const after = (await owner.agent.get(`/api/runbooks/${book.id}`)).body;
    expect(after.version).toBe(2);
    expect(after.title).toBe(results.find((r) => r.status === 200).body.title);
  });

  it('lets only owners archive, and hides archived runbooks', async () => {
    const book = await create();
    expect((await member.agent.delete(`/api/runbooks/${book.id}`)).status).toBe(403);
    expect((await owner.agent.delete(`/api/runbooks/${book.id}`)).status).toBe(204);
    const list = await owner.agent.get('/api/runbooks');
    expect(list.body.items.map((r) => r.id)).not.toContain(book.id);
  });

  it('answers 404 for a malformed id', async () => {
    expect((await owner.agent.get('/api/runbooks/not-an-id')).status).toBe(404);
  });
});
