import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { TOKEN_KEY } from '../api/client';

interface SessionValue {
  /** The bearer token, or null when signed out. Held in sessionStorage for this browser tab only. */
  token: string | null;
  setToken: (token: string | null) => void;
  signOut: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(readStoredToken);

  const setToken = useCallback((next: string | null) => {
    try {
      if (next) sessionStorage.setItem(TOKEN_KEY, next);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      // Storage unavailable (private mode): keep the token in memory only.
    }
    setTokenState(next);
  }, []);

  const signOut = useCallback(() => setToken(null), [setToken]);
  const value = useMemo(() => ({ token, setToken, signOut }), [token, setToken, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside SessionProvider');
  return value;
}
