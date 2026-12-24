import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { ago } from '../lib/format.js';
import { useAction, useResource } from '../lib/hooks.js';
import { ErrorNote, Loaded } from './ui.jsx';

function progress(run) {
  if (run.status === 'active') {
    return `${run.steps.filter((s) => s.outcome !== 'pending').length} of ${run.steps.length} steps done`;
  }
  const problems = run.steps.filter((s) => s.outcome === 'failed' || s.outcome === 'workaround').length;
  if (problems > 0) return `${problems} of ${run.steps.length} steps had problems`;
  return run.status === 'abandoned' ? 'Abandoned' : 'No problems recorded';
}

export function RunList({ runbookId }) {
  const query = runbookId ? `/runs?runbook=${runbookId}` : '/runs';
  const first = useResource(query);
  const [older, setOlder] = useState({ items: [], nextCursor: undefined });

  const more = useAction(async (cursor) => {
    const page = await api.get(`${query}${runbookId ? '&' : '?'}before=${cursor}`);
    setOlder((o) => ({ items: [...o.items, ...page.items], nextCursor: page.nextCursor }));
  });

  return (
    <Loaded resource={first}>
      {(page) => {
        const runs = [...page.items, ...older.items];
        const cursor = older.nextCursor === undefined ? page.nextCursor : older.nextCursor;
        if (runs.length === 0) return <p className="muted">No runs yet. Start a drill from a runbook to record the first one.</p>;
        return (
          <>
            <ul className="rows">
              {runs.map((run) => (
                <li key={run.id}>
                  <Link to={`/runs/${run.id}`} className="row run-row">
                    <span className={`kind kind-${run.kind}`}>{run.kind === 'incident' ? 'Incident' : 'Drill'}</span>
                    <span className="row-main">
                      <strong>{run.runbookTitle}</strong>
                      <span className="muted">{progress(run)}</span>
                    </span>
                    {run.status === 'active' && <span className="live">Live</span>}
                    <span className="muted row-end">{ago(run.startedAt)} by {run.startedByName}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <ErrorNote error={more.error} />
            {cursor && <button type="button" className="button" disabled={more.busy} onClick={() => more.run(cursor)}>Show older runs</button>}
          </>
        );
      }}
    </Loaded>
  );
}
