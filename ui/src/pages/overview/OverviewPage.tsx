import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, fetchMe, fetchReady, login, type MeOut, type ReadyOut } from '../../api/client';
import { useSession } from '../../auth/SessionContext';
import { AuthFlow } from '../../components/AuthFlow';
import { decodeToken, formatDuration, secondsLeft, tamperSignature } from '../../lib/jwt';
import { useInterval } from '../../hooks/useInterval';

/** Usernames of the synthetic demo users (app/seed.py). Passwords are never stored here. */
export const DEMO_USERNAMES = ['demo-admin', 'demo-reviewer', 'demo-operator', 'demo-agent', 'demo-user'];

const CLAIM_HELP: Record<string, string> = {
  sub: 'Subject: the user id the token belongs to.',
  roles: 'Roles at issue time. Permissions are re-derived from these on every request.',
  clr: 'Clearance level the roles grant.',
  iss: 'Issuer. Must match IDENTITY_JWT_ISSUER.',
  aud: 'Audience. The token is refused for any other service.',
  iat: 'Issued at (Unix seconds).',
  exp: 'Expiry (Unix seconds). After this the token is refused.',
};

type Verdict =
  | { kind: 'valid'; me: MeOut }
  | { kind: 'refused'; code: string; message: string }
  | { kind: 'error'; message: string };

export function OverviewPage() {
  const { token, setToken } = useSession();
  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">Chapter 32 · Agent identity</p>
          <h1>Sign in and inspect a token</h1>
          <p className="subtitle">
            Log in with a synthetic demo user, read the signed token the server issued, and ask the server
            whether it still accepts it. The browser decodes the token for display only. The server does the verification.
          </p>
        </div>
      </header>

      <StatusCards token={token} />

      <section className="card enter" aria-labelledby="flow-title">
        <div className="card-head">
          <h2 id="flow-title">How a request is checked</h2>
          <span className="small muted">Packets show the order of checks</span>
        </div>
        <AuthFlow />
      </section>

      <div className="grid grid-2">
        <SignInCard onToken={setToken} />
        {token ? <TokenInspector token={token} onSignOut={() => setToken(null)} /> : <EmptyInspector />}
      </div>
    </>
  );
}

function StatusCards({ token }: { token: string | null }) {
  const [ready, setReady] = useState<{ state: 'loading' | 'ok' | 'down'; data?: ReadyOut }>({ state: 'loading' });
  const [now, setNow] = useState(() => Date.now());
  useInterval(() => setNow(Date.now()), 1000);

  useEffect(() => {
    let alive = true;
    fetchReady()
      .then((data) => alive && setReady({ state: 'ok', data }))
      .catch(() => alive && setReady({ state: 'down' }));
    return () => {
      alive = false;
    };
  }, []);

  const decoded = token ? decodeToken(token) : null;
  const left = decoded ? secondsLeft(decoded.payload, now) : null;
  const clearance = typeof decoded?.payload.clr === 'string' ? decoded.payload.clr : 'none';

  return (
    <div className="grid grid-4" aria-label="Status">
      <article className="card stat enter">
        <p className="eyebrow">Identity API</p>
        <p className="stat-value">
          <span className={`pulse-dot ${ready.state === 'ok' ? '' : 'pulse-off'}`} aria-hidden="true" />
          {ready.state === 'loading' ? 'checking' : ready.state === 'ok' ? 'ready' : 'unreachable'}
        </p>
        <p className="small muted">
          {ready.data ? `store ${ready.data.store} · limits ${ready.data.rate_limit_backend} · kid ${ready.data.signing_kid}` : 'GET /health/ready'}
        </p>
      </article>
      <article className="card stat enter">
        <p className="eyebrow">Token lifetime</p>
        <p className="stat-value count-up">{left === null ? '-' : left === 0 ? 'expired' : formatDuration(left)}</p>
        <p className="small muted">Short-lived by design: 900 seconds by default</p>
      </article>
      <article className="card stat enter">
        <p className="eyebrow">Clearance in token</p>
        <p className="stat-value">{clearance}</p>
        <p className="small muted">Highest classification the roles allow</p>
      </article>
      <article className="card stat enter">
        <p className="eyebrow">Login limits</p>
        <p className="stat-value">5 / user</p>
        <p className="small muted">and 20 per source address, per 60 seconds</p>
      </article>
    </div>
  );
}

function SignInCard({ onToken }: { onToken: (token: string) => void }) {
  const [username, setUsername] = useState('demo-user');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const out = await login(username, password);
      onToken(out.access_token);
      setPassword('');
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError(`Too many attempts. Try again in ${err.retryAfter ?? 60} seconds.`);
      } else if (err instanceof ApiError && err.status === 401) {
        setError('Username or password is incorrect.');
      } else {
        setError(err instanceof Error ? err.message : 'Sign-in failed.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card enter" aria-labelledby="signin-title">
      <div className="card-head">
        <h2 id="signin-title">Sign in</h2>
        <span className="pill pill-info"><span className="pill-dot" />POST /v1/auth/login</span>
      </div>
      <p className="small muted">Demo users are synthetic. Enter the local demo password from your compose or local configuration. It is sent once and not kept.</p>
      <form onSubmit={submit} className="stack" aria-describedby={error ? 'signin-error' : undefined}>
        <div className="field">
          <label htmlFor="username">Username</label>
          <input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="local demo password"
            required
          />
        </div>
        <div className="row" role="group" aria-label="Demo users">
          {DEMO_USERNAMES.map((name) => (
            <button key={name} type="button" className={`btn btn-sm ${username === name ? 'btn-primary' : ''}`} onClick={() => setUsername(name)}>
              {name}
            </button>
          ))}
        </div>
        {error && (
          <p id="signin-error" className="banner banner-bad" role="alert">{error}</p>
        )}
        <div className="row">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in and get a token'}
          </button>
        </div>
      </form>
    </section>
  );
}

function EmptyInspector() {
  return (
    <section className="card enter" aria-labelledby="inspector-title">
      <div className="card-head"><h2 id="inspector-title">Token inspector</h2></div>
      <div className="empty-state">
        <div className="empty-orb" aria-hidden="true" />
        <h3>No token yet</h3>
        <p>Sign in to see the header, the claims and the server's verdict.</p>
      </div>
    </section>
  );
}

function TokenInspector({ token, onSignOut }: { token: string; onSignOut: () => void }) {
  const decoded = decodeToken(token);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [checking, setChecking] = useState(false);

  async function check(candidate: string) {
    setChecking(true);
    try {
      const me = await fetchMe(candidate);
      setVerdict({ kind: 'valid', me });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setVerdict({ kind: 'refused', code: err.code, message: err.message });
      } else {
        setVerdict({ kind: 'error', message: err instanceof Error ? err.message : 'Check failed.' });
      }
    } finally {
      setChecking(false);
    }
  }

  if (!decoded) {
    return (
      <section className="card enter" aria-labelledby="inspector-title">
        <div className="card-head"><h2 id="inspector-title">Token inspector</h2></div>
        <p className="banner banner-bad" role="alert">The stored token is not a JWT. Sign out and sign in again.</p>
        <button type="button" className="btn" onClick={onSignOut}>Sign out</button>
      </section>
    );
  }

  return (
    <section className="card enter" aria-labelledby="inspector-title">
      <div className="card-head">
        <h2 id="inspector-title">Token inspector</h2>
        <span className="pill pill-good"><span className="pill-dot" />signed in</span>
      </div>

      <div className="inspector-grid">
        <div>
          <p className="eyebrow">Header</p>
          <pre className="code-block" aria-label="Decoded header">{JSON.stringify(decoded.header, null, 2)}</pre>
        </div>
        <div>
          <p className="eyebrow">Claims</p>
          <dl className="claims">
            {Object.entries(decoded.payload).map(([key, value]) => (
              <div className="claim" key={key}>
                <dt><code>{key}</code></dt>
                <dd>
                  <span>{Array.isArray(value) ? value.join(', ') : String(value)}</span>
                  {CLAIM_HELP[key] && <span className="hint">{CLAIM_HELP[key]}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <p className="small muted wrap-text">
        Signature segment: <code>{decoded.signature.slice(0, 12)}…</code>. The browser does not check it. Use the server check below.
      </p>

      <div className="row">
        <button type="button" className="btn btn-good" disabled={checking} onClick={() => check(token)}>
          Ask the server: is this token valid?
        </button>
        <button type="button" className="btn btn-bad" disabled={checking} onClick={() => check(tamperSignature(token))}>
          Try a forged copy
        </button>
        <button type="button" className="btn btn-ghost" onClick={onSignOut}>Sign out</button>
      </div>

      {verdict && <Verdicts verdict={verdict} />}
    </section>
  );
}

function Verdicts({ verdict }: { verdict: Verdict }) {
  if (verdict.kind === 'valid') {
    return (
      <div className="verdict verdict-good enter" role="status">
        <p><strong>Accepted.</strong> GET /v1/auth/me returned the principal below.</p>
        <p className="small">user {verdict.me.user_id} · clearance {verdict.me.clearance}</p>
        <div className="chips" aria-label="Permissions">
          {verdict.me.permissions.map((p) => <span className="chip" key={p}>{p}</span>)}
        </div>
      </div>
    );
  }
  if (verdict.kind === 'refused') {
    return (
      <div className="verdict verdict-bad enter" role="status">
        <p><strong>Refused</strong> with code <code>{verdict.code}</code>.</p>
        <p className="small">{verdict.message}</p>
      </div>
    );
  }
  return <p className="banner banner-bad" role="alert">{verdict.message}</p>;
}
