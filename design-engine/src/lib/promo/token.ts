import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Sales identity for the promo editor.
 *
 * The host system (the promo site, written in Java) signs a short-lived
 * HS256 JWT with a secret it shares with the design engine, and opens the
 * iframe with `?token=<jwt>`. Claims:
 *
 *   sub   sales rep id (required, stable id in the host system)
 *   name  display name (optional)
 *   org   host / tenant id (optional, defaults to "default")
 *   exp   expiry, unix seconds (required)
 *
 * Every promo API call carries the token in `Authorization: Bearer <jwt>`,
 * and every version query is scoped to (org, sub), so a rep only ever sees
 * their own versions.
 */

export interface PromoSession {
  salesId: string;
  salesName: string | null;
  org: string;
  /** Unix seconds */
  exp: number;
}

const DEV_FALLBACK_SECRET = 'promo-dev-secret-do-not-use-in-production';
const CLOCK_SKEW_SECONDS = 60;
/** Upper bound on how far in the future a token may expire. */
const MAX_LIFETIME_SECONDS = 24 * 60 * 60;

export function devTokensEnabled(): boolean {
  return process.env.PROMO_DEV_TOKENS === '1';
}

function getSecret(): string | null {
  const secret = process.env.PROMO_EMBED_SECRET;
  if (secret && secret.length >= 16) return secret;
  // Demo / local testing only: lets the dev token page work before a real
  // secret is shared with the host system.
  if (devTokensEnabled()) return secret || DEV_FALLBACK_SECRET;
  return null;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

export function signPromoToken(
  claims: { sub: string; name?: string; org?: string },
  ttlSeconds = 8 * 60 * 60,
): string {
  const secret = getSecret();
  if (!secret) throw new Error('PROMO_EMBED_SECRET not configured');
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({ ...claims, iat: now, exp: now + Math.min(ttlSeconds, MAX_LIFETIME_SECONDS) }),
  );
  return `${header}.${payload}.${sign(`${header}.${payload}`, secret)}`;
}

export type VerifyResult =
  | { ok: true; session: PromoSession }
  | { ok: false; reason: string };

export function verifyPromoToken(token: string | null | undefined): VerifyResult {
  if (!token) return { ok: false, reason: 'missing token' };
  const secret = getSecret();
  if (!secret) return { ok: false, reason: 'PROMO_EMBED_SECRET not configured' };

  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'malformed token' };
  const [h, p, s] = parts;

  let header: { alg?: string };
  let payload: { sub?: unknown; name?: unknown; org?: unknown; exp?: unknown };
  try {
    header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
  } catch {
    return { ok: false, reason: 'malformed token' };
  }
  if (header.alg !== 'HS256') return { ok: false, reason: 'unsupported alg' };

  const expected = Buffer.from(sign(`${h}.${p}`, secret));
  const actual = Buffer.from(s);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return { ok: false, reason: 'invalid signature' };
  }

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number') return { ok: false, reason: 'token has no exp' };
  if (payload.exp + CLOCK_SKEW_SECONDS < now) return { ok: false, reason: 'token expired' };
  if (payload.exp - now > MAX_LIFETIME_SECONDS + CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: 'token lifetime too long' };
  }
  if (typeof payload.sub !== 'string' && typeof payload.sub !== 'number') {
    return { ok: false, reason: 'token has no sub' };
  }
  const salesId = String(payload.sub).trim();
  if (!salesId || salesId.length > 128) return { ok: false, reason: 'invalid sub' };

  const org = typeof payload.org === 'string' && payload.org.trim() ? payload.org.trim().slice(0, 64) : 'default';
  const salesName = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 128) : null;

  return { ok: true, session: { salesId, salesName, org, exp: payload.exp } };
}

/** Read and verify `Authorization: Bearer <token>` from an API request. */
export function sessionFromRequest(req: Request): VerifyResult {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : null;
  return verifyPromoToken(token);
}
