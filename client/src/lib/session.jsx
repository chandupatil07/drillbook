import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const SessionContext = createContext(null);

/** `session` is undefined while loading, null when signed out. */
export function SessionProvider({ children }) {
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    api.get('/auth/me').then(setSession, () => setSession(null));
  }, []);

  const value = useMemo(() => ({ session, setSession }), [session]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
