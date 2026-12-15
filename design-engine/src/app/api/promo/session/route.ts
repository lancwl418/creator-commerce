import { authorize, promoJson } from '@/lib/promo/api';
import { getPromoVersionStore } from '@/lib/promo/versionStore';
import type { PromoSessionInfo } from '@/lib/promo/types';

/** GET /api/promo/session — who the token says this is, and which storage is active. */
export async function GET(req: Request) {
  const auth = authorize(req);
  if (!auth.ok) return auth.response;
  const info: PromoSessionInfo = {
    salesId: auth.session.salesId,
    salesName: auth.session.salesName,
    org: auth.session.org,
    storage: getPromoVersionStore().kind,
  };
  return promoJson(info);
}
