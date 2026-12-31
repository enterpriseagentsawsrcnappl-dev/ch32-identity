import { describe, expect, it } from 'vitest';
import { decodeToken, formatDuration, secondsLeft, tamperSignature } from './jwt';
import { makeToken } from '../test/fetchMock';

describe('decodeToken', () => {
  it('reads the header and payload and keeps the signature segment', () => {
    const token = makeToken({ sub: 'demo-user', roles: ['end_user'], exp: 2_000_000_000 });
    const decoded = decodeToken(token);
    expect(decoded?.header).toEqual({ alg: 'HS256', typ: 'JWT', kid: 'key-1-abc123' });
    expect(decoded?.payload.sub).toBe('demo-user');
    expect(decoded?.payload.roles).toEqual(['end_user']);
    expect(decoded?.signature.length).toBeGreaterThan(0);
  });

  it('returns null for anything that is not three segments of JSON', () => {
    expect(decodeToken('not-a-token')).toBeNull();
    expect(decodeToken('a.b.c')).toBeNull();
    expect(decodeToken('')).toBeNull();
  });

  it('decodes segments without padding (base64url)', () => {
    const token = makeToken({ sub: 'x' });
    expect(decodeToken(token)?.payload.sub).toBe('x');
  });
});

describe('tamperSignature', () => {
  it('changes only the signature, so the payload stays the same', () => {
    const token = makeToken({ sub: 'demo-user', exp: 2_000_000_000 });
    const forged = tamperSignature(token);
    const [h1, p1, s1] = token.split('.');
    const [h2, p2, s2] = forged.split('.');
    expect(h2).toBe(h1);
    expect(p2).toBe(p1);
    expect(s2).not.toBe(s1);
    expect(s2.length).toBe(s1.length);
  });

  it('returns the input unchanged when it has no signature segment', () => {
    expect(tamperSignature('abc')).toBe('abc');
    expect(tamperSignature('a.b.')).toBe('a.b.');
  });

  it('flips the first character between A and B, so the result always differs', () => {
    expect(tamperSignature('h.p.Axyz').split('.')[2]).toBe('Bxyz');
    expect(tamperSignature('h.p.Bxyz').split('.')[2]).toBe('Axyz');
    expect(tamperSignature('h.p.cxyz').split('.')[2]).toBe('Bxyz');
  });
});

describe('secondsLeft and formatDuration', () => {
  it('counts down to exp and never goes below zero', () => {
    expect(secondsLeft({ exp: 1000 }, 900_000)).toBe(100);
    expect(secondsLeft({ exp: 1000 }, 2_000_000)).toBe(0);
  });

  it('returns null when exp is missing', () => {
    expect(secondsLeft({ sub: 'x' }, 0)).toBeNull();
  });

  it('formats minutes and zero-padded seconds', () => {
    expect(formatDuration(0)).toBe('0m 00s');
    expect(formatDuration(905)).toBe('15m 05s');
  });
});
