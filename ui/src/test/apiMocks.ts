import spec from './fixtures/openapi.json';
import { makeToken, stubFetch, type MockReply } from './fetchMock';

export const READY = { status: 'ok', store: 'memory', rate_limit_backend: 'memory', signing_kid: 'key-1-abc123' };

/** The identity API as the UI sees it: readiness, the real OpenAPI document, login and /me. */
export function stubIdentityApi(overrides: (url: string, init: RequestInit) => MockReply | undefined = () => undefined) {
  return stubFetch((url, init) => {
    const custom = overrides(url, init);
    if (custom) return custom;
    if (url === '/health/ready') return { body: READY };
    if (url === '/openapi.json') return { body: spec };
    if (url === '/v1/auth/login') {
      const body = JSON.parse(String(init.body)) as { username: string };
      const token = makeToken({ sub: body.username, roles: ['end_user'], clr: 'public', iss: 'agentic-identity', aud: 'agentic-platform-api', iat: 1, exp: Math.floor(Date.now() / 1000) + 900 });
      return { body: { access_token: token, token_type: 'bearer', expires_in: 900, roles: ['end_user'], clearance: 'public' } };
    }
    if (url === '/v1/auth/me') {
      // Test convention: a signature starting with "B" is a forged copy (see tamperSignature).
      const auth = (init.headers as Record<string, string>).Authorization ?? '';
      const signature = auth.replace('Bearer ', '').split('.')[2] ?? '';
      if (signature.startsWith('B')) return { status: 401, body: { code: 'invalid_token', message: 'token is invalid or expired' } };
      return { body: { user_id: 'demo-user', roles: ['end_user'], clearance: 'public', permissions: ['documents:read'] } };
    }
    return { status: 404, body: { code: 'not_found', message: 'not found' } };
  });
}
