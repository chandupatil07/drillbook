import { CopyButton, ErrorNote } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { useAction, useTitle } from '../lib/hooks.js';
import { useSession } from '../lib/session.jsx';

export function Team() {
  const { session, setSession } = useSession();
  const { workspace } = session;
  useTitle('Team');
  const rotate = useAction(async () => {
    if (window.confirm('Replace the invite code? The old one stops working.')) setSession(await api.post('/auth/invite-code'));
  });
  return (
    <>
      <h1>{workspace.name}</h1>
      {workspace.inviteCode && (
        <section className="panel invite">
          <h2>Invite code</h2>
          <p>Anyone with this code can join and see every runbook.</p>
          <div className="actions">
            <code>{workspace.inviteCode}</code>
            <CopyButton text={workspace.inviteCode} />
            <button type="button" className="button small" disabled={rotate.busy} onClick={rotate.run}>Replace code</button>
          </div>
          <ErrorNote error={rotate.error} />
        </section>
      )}
      <h2>Members</h2>
      <ul className="rows">
        {workspace.members.map((m) => (
          <li key={m.id} className="row">
            <span className="row-main"><strong>{m.name}</strong><span className="muted">{m.email}</span></span>
            <span className="muted">{m.role === 'owner' ? 'Owner' : 'Member'}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
