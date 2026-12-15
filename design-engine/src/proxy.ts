import { NextResponse } from 'next/server';

/**
 * Limits which sites may embed the promo design tool. Applies only to
 * /embed/promo; every other page (including the POD /embed pages that live
 * integrations use) is left exactly as before.
 *
 * PROMO_FRAME_ANCESTORS: space-separated origins, e.g.
 *   "https://promo.example.com https://staging.promo.example.com"
 * Unset = no restriction (demo).
 */
export function proxy() {
  const res = NextResponse.next();
  const ancestors = process.env.PROMO_FRAME_ANCESTORS?.trim();
  if (ancestors) {
    res.headers.set('Content-Security-Policy', `frame-ancestors 'self' ${ancestors}`);
  }
  return res;
}

export const config = {
  matcher: ['/embed/promo'],
};
