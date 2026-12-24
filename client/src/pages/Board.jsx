import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkline } from '../components/Forecast.jsx';
import { Loaded, StatusTag } from '../components/ui.jsx';
import { drillAdvice, plural } from '../lib/format.js';
import { useResource, useTitle } from '../lib/hooks.js';

function headline(books) {
  const ready = books.filter((b) => b.health.status === 'ready').length;
  if (ready === books.length) return 'Every runbook is ready.';
  return `${ready} of ${plural(books.length, 'runbook')} would hold up today.`;
}

export function Board() {
  useTitle('Runbooks');
  const [search, setSearch] = useState('');
  const resource = useResource('/runbooks');

  return (
    <Loaded resource={resource}>
      {({ items }) => {
        if (items.length === 0) {
          return (
            <div className="empty">
              <h1>Write your first runbook</h1>
              <p>Start with the outage you would least like to handle from memory.</p>
              <Link className="button primary" to="/runbooks/new">New runbook</Link>
            </div>
          );
        }
        const term = search.trim().toLowerCase();
        const shown = items.filter((b) => `${b.title} ${b.service}`.toLowerCase().includes(term));
        return (
          <>
            <div className="page-head">
              <h1>{headline(items)}</h1>
              <Link className="button primary" to="/runbooks/new">New runbook</Link>
            </div>
            <div className="toolbar">
              <input type="search" aria-label="Search runbooks" placeholder="Search by title or service" value={search} onChange={(e) => setSearch(e.target.value)} />
              <span className="muted">Least trusted first</span>
            </div>
            {shown.length === 0 && <p className="muted">No runbook matches “{search}”.</p>}
            <ul className="rows">
              {shown.map((book) => (
                <li key={book.id}>
                  <Link to={`/runbooks/${book.id}`} className="row book-row">
                    <span className="score">{book.health.score}</span>
                    <span className="row-main">
                      <strong>{book.title}</strong>
                      <span className="muted">
                        <span className="mono">{book.service}</span>, {plural(book.stepCount, 'step')}
                        {book.health.openIssues > 0 && `, ${plural(book.health.openIssues, 'step')} to fix`}
                      </span>
                    </span>
                    <Sparkline points={book.health.forecast} />
                    <span className="row-end">
                      <StatusTag status={book.health.status} />
                      <span className="muted">{drillAdvice(book.health)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        );
      }}
    </Loaded>
  );
}
