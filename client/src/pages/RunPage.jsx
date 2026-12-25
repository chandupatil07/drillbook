import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Command, CopyButton, ErrorNote, Field, Loaded, OutcomeTag } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { OUTCOME, clock, dayTime, duration, plural } from '../lib/format.js';
import { useAction, useResource, useTitle } from '../lib/hooks.js';

function Timer({ start, end }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (end) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [end]);
  return <span className="timer">{duration(start, end ?? now)}</span>;
}

/** Subscribes to live changes while the run is active. EventSource reconnects by itself. */
function useLiveRun(id, active, onChange) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    if (!active) return undefined;
    const source = new EventSource(`/api/runs/${id}/events`);
    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.onmessage = (event) => onChange(JSON.parse(event.data));
    return () => source.close();
  }, [id, active, onChange]);
  return connected;
}

function RecordOutcome({ step, onRecord, busy, error }) {
  const [problem, setProblem] = useState(null); // 'workaround' | 'failed' while writing the note
  const [note, setNote] = useState('');

  if (problem) {
    return (
      <form className="record" onSubmit={(e) => { e.preventDefault(); onRecord(step.key, problem, note); }}>
        <Field label={problem === 'failed' ? 'What went wrong?' : 'What did you do instead?'}>
          <textarea autoFocus required rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <ErrorNote error={error} />
        <div className="actions">
          <button className="button primary" disabled={busy}>Save outcome</button>
          <button type="button" className="button" onClick={() => setProblem(null)}>Back</button>
        </div>
      </form>
    );
  }
  return (
    <div className="record">
      <ErrorNote error={error} />
      <div className="actions">
        <button type="button" className="button primary" disabled={busy} onClick={() => onRecord(step.key, 'worked', '')}>Worked</button>
        <button type="button" className="button" disabled={busy} onClick={() => setProblem('workaround')}>Needed a workaround</button>
        <button type="button" className="button" disabled={busy} onClick={() => setProblem('failed')}>Failed</button>
        <button type="button" className="button" disabled={busy} onClick={() => onRecord(step.key, 'skipped', '')}>Skip</button>
      </div>
    </div>
  );
}

/** Open issues by step key, leaving out steps reworded since this run copied them. */
function openIssues(run, book) {
  if (!book) return new Map(); // still loading or failed: the run works without warnings
  const current = new Map(book.steps.map((s) => [s.key, s.fingerprint]));
  const issues = new Map(book.health.steps.map((s) => [s.key, s.openIssue]));
  return new Map(run.steps.filter((s) => current.get(s.key) === s.fingerprint).map((s) => [s.key, issues.get(s.key)]));
}

function RunStep({ step, issue, isNext, canRecord, onChange, runId }) {
  const [open, setOpen] = useState(false);
  const record = useAction(async (key, outcome, note) => onChange(await api.post(`/runs/${runId}/steps/${key}`, { outcome, note })));
  const pending = step.outcome === 'pending';
  const expanded = pending && canRecord && (isNext || open);

  return (
    <li className={`run-step ${expanded ? 'is-open' : ''}`} aria-current={isNext && canRecord ? 'step' : undefined}>
      <div className="section-head">
        <h3>{step.title}{step.critical && <span className="critical">Critical</span>}</h3>
        {pending && canRecord && !isNext && (
          <button type="button" className="button small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Open'}</button>
        )}
        {(!pending || !canRecord) && <OutcomeTag outcome={step.outcome} />}
      </div>
      {expanded && (
        <>
          {issue && <p className="issue"><strong>{OUTCOME[issue.outcome]} last time:</strong> {issue.note}</p>}
          {step.instruction && <p className="prewrap">{step.instruction}</p>}
          <Command>{step.command}</Command>
          <RecordOutcome step={step} onRecord={record.run} busy={record.busy} error={record.error} />
        </>
      )}
      {!pending && <p className="muted">{step.resolvedByName} at {clock(step.resolvedAt)}{step.note && <>: <span className="note">{step.note}</span></>}</p>}
    </li>
  );
}

function EndRun({ run, onChange }) {
  const [summary, setSummary] = useState('');
  const end = useAction(async (status) => onChange(await api.post(`/runs/${run.id}/end`, { status, summary })));
  const criticalLeft = run.steps.filter((s) => s.critical && s.outcome === 'pending').length;
  const abandon = () => {
    if (window.confirm('Abandon this run? Outcomes recorded so far are kept.')) end.run('abandoned');
  };
  return (
    <section className="end-run">
      <h2>Finish</h2>
      <Field label="Summary (optional)"><textarea rows={3} maxLength={4000} value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
      <ErrorNote error={end.error} />
      <div className="actions">
        <button type="button" className="button primary" disabled={end.busy || criticalLeft > 0} onClick={() => end.run('completed')}>Complete run</button>
        <button type="button" className="button" disabled={end.busy} onClick={abandon}>Abandon</button>
      </div>
      {criticalLeft > 0 && <p className="muted">{plural(criticalLeft, 'critical step')} still to record.</p>}
    </section>
  );
}

function RunView({ run, setRun }) {
  const active = run.status === 'active';
  const connected = useLiveRun(run.id, active, setRun);
  const issues = openIssues(run, useResource(`/runbooks/${run.runbook}`).data);
  const next = run.steps.find((s) => s.outcome === 'pending');
  const done = run.steps.filter((s) => s.outcome !== 'pending').length;
  const problems = run.steps.filter((s) => s.outcome === 'failed' || s.outcome === 'workaround').length;
  const nightMode = active && run.kind === 'incident';
  useTitle(`${run.kind === 'incident' ? 'Incident' : 'Drill'}: ${run.runbookTitle}`);

  // A live incident turns the whole page dark: easier at 3 a.m., and impossible to mistake for a drill.
  useEffect(() => {
    document.documentElement.classList.toggle('night', nightMode);
    return () => document.documentElement.classList.remove('night');
  }, [nightMode]);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="muted">
            <span className={`kind kind-${run.kind}`}>{run.kind === 'incident' ? 'Incident' : 'Drill'}</span>{' '}
            started {dayTime(run.startedAt)} by {run.startedByName}
          </p>
          <h1>{run.runbookTitle}</h1>
          <p><Link to={`/runbooks/${run.runbook}`}>Open the runbook</Link> <span className="muted">This run uses version {run.runbookVersion}.</span></p>
        </div>
        <div className="run-clock">
          <Timer start={run.startedAt} end={run.endedAt} />
          <span className="muted" role="status">
            {active ? (connected ? 'Live for everyone on the team' : 'Reconnecting…') : run.status === 'completed' ? 'Completed' : 'Abandoned'}
          </span>
        </div>
      </div>

      <div className="progress">
        <progress max={run.steps.length} value={done} aria-label="Steps recorded" />
        <span>{done} of {run.steps.length}</span>
      </div>

      {!active && (
        <div className="panel outcome-panel">
          <p>{problems > 0 ? `${plural(problems, 'step')} did not go to plan. Fix the wording while it is fresh.` : 'No problems recorded.'}</p>
          {run.summary && <p className="prewrap">{run.summary}</p>}
          <div className="actions">
            {problems > 0 && <Link className="button primary" to={`/runbooks/${run.runbook}/edit`}>Fix the runbook</Link>}
            <CopyButton label="Copy report as Markdown" text={() => api.get(`/runs/${run.id}/report`)} />
          </div>
        </div>
      )}

      <ol className="run-steps">
        {run.steps.map((step) => (
          <RunStep key={step.key} step={step} issue={issues.get(step.key)} runId={run.id} isNext={step === next} canRecord={active} onChange={setRun} />
        ))}
      </ol>
      {active && <EndRun run={run} onChange={setRun} />}
    </>
  );
}

export function RunPage() {
  const { id } = useParams();
  const resource = useResource(`/runs/${id}`);
  return <Loaded resource={resource}>{(run) => <RunView key={run.id} run={run} setRun={resource.setData} />}</Loaded>;
}
