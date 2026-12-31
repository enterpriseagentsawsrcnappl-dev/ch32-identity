import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { SessionProvider } from '../auth/SessionContext';
import { TOKEN_KEY } from '../api/client';

/** Renders the full app at `route` with the real router and session provider. */
export function renderApp(route = '/', token: string | null = null) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  return render(
    <MemoryRouter initialEntries={[route]}>
      <SessionProvider>
        <App />
      </SessionProvider>
    </MemoryRouter>,
  );
}

export function renderWithSession(ui: ReactElement, token: string | null = null) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  return render(
    <MemoryRouter>
      <SessionProvider>{ui}</SessionProvider>
    </MemoryRouter>,
  );
}
