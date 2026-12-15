import { notFound } from 'next/navigation';
import PromoDevHost from '@/components/promo/PromoDevHost';
import { devTokensEnabled } from '@/lib/promo/token';

/**
 * Demo host for the promo editor: pick a made-up sales rep and a product, and
 * the editor opens in an iframe the way the promo site will open it. Only
 * available with PROMO_DEV_TOKENS=1.
 */

export const dynamic = 'force-dynamic';

export default function PromoDevPage() {
  if (!devTokensEnabled()) notFound();
  return <PromoDevHost />;
}
