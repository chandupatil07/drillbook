import { useState } from 'react';
import { ErrorNote, Field } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAction, useTitle } from '../lib/hooks.js';
import { useSession } from '../lib/session.jsx';

const MODES = { login: 'Sign in', create: 'New workspace', join: 'Join a team' };

export function SignIn() {
  const [mode, setMode] = useState('login');
  const { setSession } = useSession();
  useTitle(MODES[mode]);

  const submit = useAction(async (form) => {
    const values = Object.fromEntries(new FormData(form));
    setSession(await api.post(mode === 'login' ? '/auth/login' : '/auth/register', values));
  });

  return (
    <main className="sign-in">
      <section className="pitch">
        <p className="brand">Drillbook</p>
        <h1>Your runbook worked in March. Does it still?</h1>
        <p>
          Drillbook keeps the steps your team follows in an outage, records what happens each time someone uses them,
          and lowers its confidence as that proof gets old.
        </p>
      </section>
      <section className="auth">
        <div className="modes" role="group" aria-label="Choose how to continue">
          {Object.entries(MODES).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>
          ))}
        </div>
        <form key={mode} onSubmit={(e) => { e.preventDefault(); submit.run(e.currentTarget); }}>
          {mode !== 'login' && <Field label="Your name"><input name="name" required maxLength={80} autoComplete="name" /></Field>}
          {mode === 'create' && <Field label="Workspace name" hint="Usually your team or company."><input name="workspaceName" required maxLength={80} /></Field>}
          {mode === 'join' && <Field label="Invite code" hint="Ask the workspace owner for it."><input name="inviteCode" required maxLength={40} /></Field>}
          <Field label="Email"><input name="email" type="email" required autoComplete="email" /></Field>
          <Field label="Password" hint={mode === 'login' ? undefined : 'At least 10 characters.'}>
            <input name="password" type="password" required minLength={mode === 'login' ? 1 : 10} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </Field>
          <ErrorNote error={submit.error} />
          <button className="button primary" disabled={submit.busy}>{mode === 'login' ? 'Sign in' : mode === 'create' ? 'Create workspace' : 'Join team'}</button>
        </form>
      </section>
    </main>
  );
}
