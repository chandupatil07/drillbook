import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { signUp, useTestApp } from './helpers.js';

const app = useTestApp('auth');
const account = { name: 'Asha', email: 'Asha@Example.com', password: 'correct-horse', workspaceName: 'Acme' };

describe('auth', () => {
  it('registers, sets an httpOnly cookie, and never returns the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(account);
    expect(res.status).toBe(201);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Strict/);
    expect(res.body.user).toMatchObject({ email: 'asha@example.com', role: 'owner' });
    expect(res.text).not.toContain('passwordHash');
  });

  it('rejects a duplicate email, including two sign-ups at the same moment', async () => {
    expect((await request(app).post('/api/auth/register').send(account)).status).toBe(409);
    const twin = { ...account, email: 'twin@example.com' };
    const results = await Promise.all([1, 2].map(() => request(app).post('/api/auth/register').send(twin)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const wrong = await request(app).post('/api/auth/login').send({ email: account.email, password: 'nope' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'x@example.com', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('logs in and out', async () => {
    const agent = request.agent(app);
    expect((await agent.post('/api/auth/login').send(account)).status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(200);
    await agent.post('/api/auth/logout');
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('rejects a forged token and operator injection', async () => {
    const forged = await request(app).get('/api/auth/me').set('Cookie', 'drillbook_session=abc.def.ghi');
    expect(forged.status).toBe(401);
    const injected = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(injected.status).toBe(400);
  });

  it('joins by invite code as a member, who cannot see or rotate the code', async () => {
    const owner = await signUp(app);
    const code = owner.session.workspace.inviteCode;
    const member = await signUp(app, { inviteCode: code });
    expect(member.session.user.role).toBe('member');
    expect(member.session.workspace.inviteCode).toBeUndefined();
    expect((await member.agent.post('/api/auth/invite-code')).status).toBe(403);

    const rotated = await owner.agent.post('/api/auth/invite-code');
    expect(rotated.body.workspace.inviteCode).not.toBe(code);
    await expect(signUp(app, { inviteCode: code })).rejects.toThrow('not valid');
  });

  it('answers malformed JSON and unknown routes in the common error format', async () => {
    const bad = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{oops');
    expect([bad.status, bad.body.error.code]).toEqual([400, 'BAD_JSON']);
    const missing = await request(app).get('/api/nothing');
    expect([missing.status, missing.body.error.code]).toEqual([404, 'NOT_FOUND']);
  });
});
