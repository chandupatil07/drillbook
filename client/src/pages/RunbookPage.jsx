import { Link, useNavigate, useParams } from 'react-router-dom';
import { Forecast } from '../components/Forecast.jsx';
import { RunList } from '../components/RunList.jsx';
import { Command, ErrorNote, Loaded, StatusTag } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { OUTCOME, ago, drillAdvice, plural } from '../lib/format.js';
import { useAction, useResource, useTitle } from '../lib/hooks.js';
import { useSession } from '../lib/session.jsx';

function StepProof({ report }) {
  if (report.timesRun === 0) return <span className="muted">Not proven in its current wording</span>;
  return (
    <span className="muted">
      {report.confidence}% confidence from {plural(report.timesRun, 'run')}. Last: {OUTCOME[report.lastOutcome].toLowerCase()}, {ago(report.lastRunAt)}
    </span>
  );
}

/** Compares neighbouring versions by step key, so a reworded step shows as changed. */
function describeChange(older, newer) {
  const before = new Map(older.steps.map((s) => [s.key, s]));
  const after = new Set(newer.steps.map((s) => s.key));
  const added = newer.steps.filter((s) => !before.has(s.key)).length;
  const removed = older.steps.filter((s) => !after.has(s.key)).length;
  const changed = newer.steps.filter((s) => before.has(s.key) && before.get(s.key).fingerprint !== s.fingerprint).length;
  const parts = [added && `${added} added`, changed && `${changed} rewritten`, removed && `${removed} removed`].filter(Boolean);
  return parts.length ? `Steps: ${parts.join(', ')}` : 'No step instructions changed';
}

function History({ book }) {
  const versions = [book, ...book.history];
  return (
    <ol className="history">
      {versions.map((v, i) => (
        <li key={v.version}>
          <strong>Version {v.version}</strong> <span className="muted">{ago(v.savedAt)} by {v.savedByName}</span>
          {v.changeNote && <div>{v.changeNote}</div>}
          {versions[i + 1] && <div className="muted">{describeChange(versions[i + 1], v)}</div>}
        </li>
      ))}
    </ol>
  );
}

function Details({ book }) {
  const navigate = useNavigate();
  const { session } = useSession();
  useTitle(book.title);
  const start = useAction(async (kind) => {
    const run = await api.post('/runs', { runbookId: book.id, kind });
    navigate(`/runs/${run.id}`);
  });
  const archive = useAction(async () => {
    if (!window.confirm(`Archive “${book.title}”? It will disappear from the list. Past runs are kept.`)) return;
    await api.delete(`/runbooks/${book.id}`);
    navigate('/');
  });
  const reports = new Map(book.health.steps.map((s) => [s.key, s]));

  if (book.archivedAt) return <><h1>{book.title}</h1><p className="lede">This runbook is archived.</p><RunList runbookId={book.id} /></>;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="mono muted">{book.service}</p>
          <h1>{book.title}</h1>
          {book.trigger && <p className="lede">Use when: {book.trigger}</p>}
        </div>
        <div className="actions">
          <button type="button" className="button danger" disabled={start.busy} onClick={() => start.run('incident')}>Start incident</button>
          <button type="button" className="button primary" disabled={start.busy} onClick={() => start.run('drill')}>Start drill</button>
        </div>
      </div>
      <ErrorNote error={start.error ?? archive.error} />

      <section className="health panel">
        <div className="health-score">
          <span className="big-score">{book.health.score}</span>
          <StatusTag status={book.health.status} />
          <p>{drillAdvice(book.health)}</p>
          <p className="muted">Proof loses half its weight every {book.halfLifeDays} days.</p>
        </div>
        <Forecast points={book.health.forecast} />
      </section>

      <div className="columns">
        <section>
          <div className="section-head">
            <h2>Steps</h2>
            <Link className="button small" to={`/runbooks/${book.id}/edit`}>Edit runbook</Link>
          </div>
          <ol className="steps">
            {book.steps.map((step) => {
              const report = reports.get(step.key);
              return (
                <li key={step.key}>
                  <h3>{step.title}{step.critical && <span className="critical">Critical</span>}</h3>
                  {step.instruction && <p className="prewrap">{step.instruction}</p>}
                  <Command>{step.command}</Command>
                  {report.openIssue && (
                    <p className="issue"><strong>{OUTCOME[report.openIssue.outcome]} {ago(report.openIssue.at)}:</strong> {report.openIssue.note}</p>
                  )}
                  <StepProof report={report} />
                </li>
              );
            })}
          </ol>
        </section>
        <aside>
          <h2>History</h2>
          <History book={book} />
          {session.user.role === 'owner' && (
            <button type="button" className="link-button" disabled={archive.busy} onClick={archive.run}>Archive this runbook</button>
          )}
        </aside>
      </div>
      <h2>Runs</h2>
      <RunList runbookId={book.id} />
    </>
  );
}

export function RunbookPage() {
  const { id } = useParams();
  const resource = useResource(`/runbooks/${id}`);
  return <Loaded resource={resource}>{(book) => <Details key={book.id} book={book} />}</Loaded>;
}
