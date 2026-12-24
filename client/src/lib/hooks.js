import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useSession } from './session.jsx';

/** Loads a GET endpoint. Ignores answers that arrive after the path has changed. */
export function useResource(path) {
  const [state, setState] = useState({ path, data: null, error: null });
  const { setSession } = useSession();

  useEffect(() => {
    let current = true;
    api.get(path).then(
      (data) => current && setState({ path, data, error: null }),
      (error) => {
        if (!current) return;
        if (error.status === 401) setSession(null); // session expired: back to sign-in
        else setState({ path, data: null, error });
      },
    );
    return () => {
      current = false;
    };
  }, [path, setSession]);

  const setData = useCallback((data) => setState({ path, data, error: null }), [path]);
  const fresh = state.path === path;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, setData };
}

/** Wraps an async action with busy and error state, and blocks double clicks. */
export function useAction(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async (...args) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action(...args);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error };
}

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Drillbook` : 'Drillbook';
  }, [title]);
}
