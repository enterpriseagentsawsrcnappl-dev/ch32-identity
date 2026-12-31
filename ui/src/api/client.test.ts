import { describe, expect, it } from 'vitest';
import { ApiError, api, fetchMe, fetchReady, login } from './client';
import { stubFetch } from '../test/fetchMock';

describe('api()', () => {
  it('returns parsed JSON on success and sends the bearer token when given', async () => {
    const { calls } = stubFetch(() => ({ body: { ok: true } }));
    const out = await api<{ ok: boolean }>('/x', { token: 'abc' });
    expect(out).toEqual({ ok: true });
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer abc');
    expect(headers['Content-Type']).toBeUndefined();
  });

  it('sends a JSON body with its content type', async () => {
    const { calls } = stubFetch(() => ({ body: {} }));
    await api('/x', { method: 'POST', body: { a: 1 } });
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.body).toBe('{"a":1}');
    expect((calls[0].init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });

  it('turns the {code, message} envelope into an ApiError with the Retry-After seconds', async () => {
    stubFetch(() => ({ status: 429, body: { code: 'rate_limited', message: 'too many' }, headers: { 'Retry-After': '42' } }));
    const err = await api('/x').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 429, code: 'rate_limited', message: 'too many', retryAfter: 42 });
  });

  it('keeps the status text when an error body is not JSON', async () => {
    stubFetch(() => ({ status: 502, body: undefined }));
    const err = (await api('/x').catch((e: unknown) => e)) as ApiError;
    expect(err.status).toBe(502);
    expect(err.code).toBe('http_error');
    expect(err.message.length).toBeGreaterThan(0);
  });

  it('ignores a Retry-After that is not a positive number', async () => {
    stubFetch(() => ({ status: 429, body: { code: 'rate_limited', message: 'x' }, headers: { 'Retry-After': 'soon' } }));
    const err = (await api('/x').catch((e: unknown) => e)) as ApiError;
    expect(err.retryAfter).toBeUndefined();
  });

  it('reports an unreachable API as code network', async () => {
    const { fn } = stubFetch(() => ({ status: 200, body: {} }));
    fn.mockRejectedValueOnce(new Error('offline'));
    const err = (await api('/x').catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBe('network');
    expect(err.status).toBe(0);
  });

  it('exposes the login, me and ready calls with the API paths', async () => {
    const { calls } = stubFetch((url) => ({ body: url.includes('login') ? { access_token: 't' } : { ok: 1 } }));
    await login('demo-user', 'pw');
    await fetchMe('t');
    await fetchReady();
    expect(calls.map((c) => c.url)).toEqual(['/v1/auth/login', '/v1/auth/me', '/health/ready']);
    expect(calls[0].init.body).toBe(JSON.stringify({ username: 'demo-user', password: 'pw' }));
  });
});
