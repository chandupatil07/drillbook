import { Link, NavLink, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { api } from './lib/api.js';
import { useAction, useTitle } from './lib/hooks.js';
import { useSession } from './lib/session.jsx';
import { RunList } from './components/RunList.jsx';
import { Board } from './pages/Board.jsx';
import { RunbookEditor } from './pages/RunbookEditor.jsx';
import { RunbookPage } from './pages/RunbookPage.jsx';
import { RunPage } from './pages/RunPage.jsx';
import { SignIn } from './pages/SignIn.jsx';
import { Team } from './pages/Team.jsx';

function Shell() {
  const { session, setSession } = useSession();
  const signOut = useAction(async () => {
    await api.post('/auth/logout');
    setSession(null);
  });
  return (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <Link to="/" className="brand">Drillbook</Link>
        <nav aria-label="Main">
          <NavLink to="/" end>Runbooks</NavLink>
          <NavLink to="/runs" end>Runs</NavLink>
          <NavLink to="/team">Team</NavLink>
        </nav>
        <span className="who">{session.user.name}</span>
        <button type="button" className="link-button" disabled={signOut.busy} onClick={signOut.run}>Sign out</button>
      </header>
      <main id="main"><Outlet /></main>
    </>
  );
}

function RunsPage() {
  useTitle('Runs');
  return (
    <>
      <h1>Runs</h1>
      <p className="lede">Every drill and incident, newest first.</p>
      <RunList />
    </>
  );
}

function NotFound() {
  useTitle('Not found');
  return (
    <>
      <h1>Page not found</h1>
      <p><Link to="/">Back to your runbooks</Link></p>
    </>
  );
}

export function App() {
  const { session } = useSession();
  if (session === undefined) return <p className="boot" role="status">Loading…</p>;
  if (!session) return <SignIn />;
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Board />} />
        <Route path="runbooks/new" element={<RunbookEditor />} />
        <Route path="runbooks/:id" element={<RunbookPage />} />
        <Route path="runbooks/:id/edit" element={<RunbookEditor />} />
        <Route path="runs" element={<RunsPage />} />
        <Route path="runs/:id" element={<RunPage />} />
        <Route path="team" element={<Team />} />
        <Route path="sign-in" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
