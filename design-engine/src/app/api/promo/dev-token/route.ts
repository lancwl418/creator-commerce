import { promoError, promoJson } from '@/lib/promo/api';
import { devTokensEnabled, signPromoToken } from '@/lib/promo/token';

/**
 * GET /api/promo/dev-token?sales=alice&name=Alice
 *
 * Demo only. Mints a token for a made-up sales rep so the promo editor can be
 * tried before the host system signs real ones. Off unless PROMO_DEV_TOKENS=1
 * — anyone who can reach this URL can act as any rep, so keep it off once
 * real sales data is in use.
 */
export async function GET(req: Request) {
  if (!devTokensEnabled()) return promoError('not found', 404);
  const url = new URL(req.url);
  const sales = url.searchParams.get('sales')?.trim().slice(0, 64);
  if (!sales || !/^[\w.@-]+$/.test(sales)) return promoError('sales must be a simple id', 400);
  const name = url.searchParams.get('name')?.trim().slice(0, 64) || sales;
  return promoJson({ token: signPromoToken({ sub: sales, name, org: 'demo' }, 8 * 60 * 60) });
}
