import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ErrorNote, Field, Loaded } from '../components/ui.jsx';
import { api } from '../lib/api.js';
import { OUTCOME } from '../lib/format.js';
import { useAction, useResource, useTitle } from '../lib/hooks.js';

const blankStep = () => ({ uiId: crypto.randomUUID(), title: '', instruction: '', command: '', critical: false });

const EMPTY = { title: '', service: '', trigger: '', halfLifeDays: 60, steps: [] };

function toDraft(book) {
  const steps = book.steps.map((s) => ({ ...s, uiId: s.key }));
  return {
    title: book.title,
    service: book.service,
    trigger: book.trigger ?? '',
    halfLifeDays: book.halfLifeDays,
    steps: steps.length ? steps : [blankStep()],
    changeNote: '',
  };
}

function StepFields({ step, index, count, issue, onChange, onMove, onRemove }) {
  const set = (field) => (e) => onChange({ ...step, [field]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const name = `step ${index + 1}`;
  return (
    <li className="panel step-fields">
      <div className="section-head">
        <h3>Step {index + 1}</h3>
        <div className="actions">
          <button type="button" className="button small" disabled={index === 0} aria-label={`Move ${name} up`} onClick={() => onMove(-1)}>Up</button>
          <button type="button" className="button small" disabled={index === count - 1} aria-label={`Move ${name} down`} onClick={() => onMove(1)}>Down</button>
          <button type="button" className="button small" disabled={count === 1} aria-label={`Remove ${name}`} onClick={onRemove}>Remove</button>
        </div>
      </div>
      {issue && <p className="issue"><strong>{OUTCOME[issue.outcome]} last time:</strong> {issue.note}</p>}
      <Field label="Title"><input value={step.title} onChange={set('title')} required maxLength={140} /></Field>
      <Field label="What to do"><textarea value={step.instruction} onChange={set('instruction')} rows={3} maxLength={4000} /></Field>
      <Field label="Command (optional)" hint="Shown with a copy button. Drillbook never runs it."><textarea className="mono" value={step.command} onChange={set('command')} rows={2} maxLength={2000} spellCheck={false} /></Field>
      <label className="check"><input type="checkbox" checked={step.critical} onChange={set('critical')} /> Critical: recovery fails without this step</label>
    </li>
  );
}

function EditorForm({ book }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(() => toDraft(book ?? EMPTY));
  const issues = new Map(book?.health.steps.map((s) => [s.key, s.openIssue]));
  const back = book ? `/runbooks/${book.id}` : '/';
  useTitle(book ? `Edit ${book.title}` : 'New runbook');

  const set = (field) => (e) => setDraft({ ...draft, [field]: e.target.value });
  const setSteps = (steps) => setDraft({ ...draft, steps });
  const move = (index, by) => {
    const steps = [...draft.steps];
    [steps[index], steps[index + by]] = [steps[index + by], steps[index]];
    setSteps(steps);
  };

  const save = useAction(async () => {
    const steps = draft.steps.map(({ key, title, instruction, command, critical }) => ({ key, title, instruction, command, critical }));
    const { changeNote, ...content } = { ...draft, halfLifeDays: Number(draft.halfLifeDays), steps };
    const saved = book
      ? await api.put(`/runbooks/${book.id}`, { ...content, changeNote, baseVersion: book.version })
      : await api.post('/runbooks', content);
    navigate(`/runbooks/${saved.id}`);
  });

  return (
    <form className="editor" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <h1>{book ? 'Edit runbook' : 'New runbook'}</h1>
      {book && <p className="lede">Rewriting a step clears its proof, because nobody has tried the new wording yet.</p>}
      <Field label="Title"><input value={draft.title} onChange={set('title')} required maxLength={140} placeholder="Restore the primary database" /></Field>
      <div className="pair">
        <Field label="Service"><input value={draft.service} onChange={set('service')} required maxLength={60} placeholder="postgres" /></Field>
        <Field label="Half-life in days" hint="Shorter for systems that change often."><input type="number" min={7} max={365} required value={draft.halfLifeDays} onChange={set('halfLifeDays')} /></Field>
      </div>
      <Field label="Use when"><input value={draft.trigger} onChange={set('trigger')} maxLength={500} placeholder="The primary has been unreachable for 2 minutes" /></Field>

      <h2>Steps</h2>
      <ol className="step-editor">
        {draft.steps.map((step, i) => (
          <StepFields
            key={step.uiId}
            step={step}
            index={i}
            count={draft.steps.length}
            issue={issues.get(step.key)}
            onChange={(next) => setSteps(draft.steps.map((s) => (s.uiId === step.uiId ? next : s)))}
            onMove={(by) => move(i, by)}
            onRemove={() => setSteps(draft.steps.filter((s) => s.uiId !== step.uiId))}
          />
        ))}
      </ol>
      <button type="button" className="button" disabled={draft.steps.length >= 40} onClick={() => setSteps([...draft.steps, blankStep()])}>Add step</button>

      {book && <Field label="What changed (optional)"><input value={draft.changeNote} onChange={set('changeNote')} maxLength={200} /></Field>}
      <ErrorNote error={save.error} />
      {save.error?.status === 409 && (
        <p>Your changes are still here. <a href={back} target="_blank" rel="noreferrer">Open the latest version</a> in a new tab, then reload this page to edit it.</p>
      )}
      <div className="actions form-end">
        <button className="button primary" disabled={save.busy}>{book ? `Save version ${book.version + 1}` : 'Create runbook'}</button>
        <Link className="button" to={back}>Cancel</Link>
      </div>
    </form>
  );
}

function ExistingRunbook({ id }) {
  const resource = useResource(`/runbooks/${id}`);
  return <Loaded resource={resource}>{(book) => <EditorForm book={book} />}</Loaded>;
}

export function RunbookEditor() {
  const { id } = useParams();
  return id ? <ExistingRunbook key={id} id={id} /> : <EditorForm />;
}
