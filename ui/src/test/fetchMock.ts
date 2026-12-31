import { vi } from 'vitest';

export interface MockReply {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

export type FetchHandler = (url: string, init: RequestInit) => MockReply | Promise<MockReply>;

/** Replaces global fetch. Every request goes through `handler`, so no test reaches the network. */
export function stubFetch(handler: FetchHandler) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init: init ?? {} });
    const reply = await handler(url, init ?? {});
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: { 'Content-Type': 'application/json', ...(reply.headers ?? {}) },
    });
  });
  vi.stubGlobal('fetch', fn);
  return { fn, calls };
}

/** Builds an unsigned-looking JWT (header.payload.signature) for display tests. */
export function makeToken(payload: Record<string, unknown>, signature = 'c2lnbmF0dXJlLWZvci10ZXN0cw'): string {
  const enc = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${enc({ alg: 'HS256', typ: 'JWT', kid: 'key-1-abc123' })}.${enc(payload)}.${signature}`;
}
