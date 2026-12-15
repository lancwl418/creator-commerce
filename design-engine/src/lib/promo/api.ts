import { NextResponse } from 'next/server';
import { sessionFromRequest, type PromoSession } from './token';
import type { PromoOwner } from './versionStore';

/**
 * Promo API routes are called only by the promo editor page, which is served
 * from this same origin inside the host's iframe. So there are no CORS
 * headers here; the Bearer token is what authorizes each call.
 */

export function promoJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function promoError(message: string, status: number) {
  return promoJson({ error: message }, status);
}

export type AuthResult =
  | { ok: true; session: PromoSession; owner: PromoOwner }
  | { ok: false; response: NextResponse };

export function authorize(req: Request): AuthResult {
  const result = sessionFromRequest(req);
  if (!result.ok) return { ok: false, response: promoError(result.reason, 401) };
  const { session } = result;
  return {
    ok: true,
    session,
    owner: { org: session.org, salesId: session.salesId, salesName: session.salesName },
  };
}
