/**
 * Client-side JWT inspection for the token inspector. This only DECODES the header and
 * payload so people can read them. It does not verify the signature: the server does that
 * (GET /v1/auth/me), and the page says so.
 */

export interface DecodedToken {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
}

function base64UrlToText(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
  return atob(padded);
}

export function decodeToken(token: string): DecodedToken | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return {
      header: JSON.parse(base64UrlToText(parts[0])) as Record<string, unknown>,
      payload: JSON.parse(base64UrlToText(parts[1])) as Record<string, unknown>,
      signature: parts[2],
    };
  } catch {
    return null;
  }
}

/** Changes one signature character. The payload stays the same, so the server must refuse it. */
export function tamperSignature(token: string): string {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[2].length === 0) return token;
  const first = parts[2][0] === 'B' ? 'A' : 'B';
  return [parts[0], parts[1], first + parts[2].slice(1)].join('.');
}

/** Seconds until `exp`, never negative. Returns null when the payload has no numeric exp. */
export function secondsLeft(payload: Record<string, unknown>, nowMs: number = Date.now()): number | null {
  const exp = payload.exp;
  if (typeof exp !== 'number') return null;
  return Math.max(0, Math.floor(exp - nowMs / 1000));
}

export function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}
