/** Thin fetch wrapper. Paths are relative: the dev and preview servers proxy them to the identity API. */

/** sessionStorage key for the access token. The password is never stored. */
export const TOKEN_KEY = 'identity.token';

/** The API's error envelope is `{code, message}`. Network failures get code `network`. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter: number | undefined;

  constructor(status: number, code: string, message: string, retryAfter?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export interface ApiOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  token?: string | null;
}

export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;

  let res: Response;
  try {
    res = await fetch(path, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network', 'The identity API could not be reached.');
  }

  if (!res.ok) {
    let code = 'http_error';
    let message = res.statusText || `HTTP ${res.status}`;
    try {
      const parsed = (await res.json()) as { code?: unknown; message?: unknown };
      if (typeof parsed.code === 'string') code = parsed.code;
      if (typeof parsed.message === 'string') message = parsed.message;
    } catch {
      // Not JSON (for example a proxy error page): keep the status text.
    }
    const retry = Number(res.headers.get('Retry-After'));
    throw new ApiError(res.status, code, message, Number.isFinite(retry) && retry > 0 ? retry : undefined);
  }
  return (await res.json()) as T;
}

// ---------------------------------------------------------------- response shapes (from app/main.py)

export interface TokenOut {
  access_token: string;
  token_type: string;
  expires_in: number;
  roles: string[];
  clearance: string;
}

export interface MeOut {
  user_id: string;
  roles: string[];
  clearance: string;
  permissions: string[];
}

export interface ReadyOut {
  status: string;
  store: string;
  rate_limit_backend: string;
  signing_kid: string;
}

export function login(username: string, password: string): Promise<TokenOut> {
  return api<TokenOut>('/v1/auth/login', { method: 'POST', body: { username, password } });
}

export function fetchMe(token: string): Promise<MeOut> {
  return api<MeOut>('/v1/auth/me', { token });
}

export function fetchReady(): Promise<ReadyOut> {
  return api<ReadyOut>('/health/ready');
}
