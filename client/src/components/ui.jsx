import { useState } from 'react';
import { OUTCOME, STATUS } from '../lib/format.js';

export function ErrorNote({ error }) {
  return error ? <p className="error-note" role="alert">{error.message}</p> : null;
}

export function StatusTag({ status }) {
  const { label, icon } = STATUS[status];
  return (
    <span className={`tag tag-${status}`}>
      <span aria-hidden="true">{icon}</span> {label}
    </span>
  );
}

export const OutcomeTag = ({ outcome }) => <span className={`outcome outcome-${outcome}`}>{OUTCOME[outcome]}</span>;

/** Shows loading and error states for useResource, then renders its children with the data. */
export function Loaded({ resource, children }) {
  if (resource.error) return <ErrorNote error={resource.error} />;
  if (!resource.data) return <p className="muted" role="status">Loading…</p>;
  return children(resource.data);
}

export function CopyButton({ text, label = 'Copy' }) {
  const [result, setResult] = useState(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(typeof text === 'function' ? await text() : text);
      setResult('Copied');
    } catch {
      setResult('Copy failed');
    }
    setTimeout(() => setResult(null), 1600);
  };
  return (
    <button type="button" className="button small" onClick={copy}>
      <span aria-live="polite">{result ?? label}</span>
    </button>
  );
}

export function Command({ children }) {
  if (!children) return null;
  return (
    <div className="command">
      <pre tabIndex={0}>{children}</pre>
      <CopyButton text={children} />
    </div>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}
