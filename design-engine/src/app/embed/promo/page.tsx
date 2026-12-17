import PromoEditorApp, { type HostProductImage } from '@/components/promo/PromoEditorApp';
import { checkHostImageUrl } from '@/lib/promo/hostImage';
import { devTokensEnabled, signPromoToken, verifyPromoToken } from '@/lib/promo/token';

/**
 * Promo design editor, opened by the promo site in an iframe:
 *
 *   /embed/promo?token=<signed JWT>&product_id=<id>&parent_origin=<host origin>
 *
 * product_id is optional: without it the rep starts from their own image.
 * product_image_url (+ optional product_name): the host's own image for
 * that product, used instead of looking the product up (products that are
 * not in our product source). Checked server side; see lib/promo/hostImage.
 *
 * The sales rep's id is the token's `sub`. Demo only (PROMO_DEV_TOKENS=1):
 * the page may be opened without a token, as `?sales_id=<id>&sales_name=<name>`
 * (or with neither, as a fake rep "demo-sales"), so the host can try the
 * tool before it signs tokens. With the demo switch off a token is required,
 * so no one can open a shared, unsigned account once live.
 * See design-engine/docs/promo-embed.md.
 */

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{
    token?: string;
    product_id?: string;
    parent_origin?: string;
    sales_id?: string;
    sales_name?: string;
    product_image_url?: string;
    product_name?: string;
  }>;
}

const DEMO_SALES_ID = 'demo-sales';

/**
 * Demo only: a token for the rep named in the URL, or for a fake rep.
 * Returns null when the demo switch is off (a real token is then required).
 */
function demoToken(salesId: string | undefined, salesName: string | undefined): string | null {
  if (!devTokensEnabled()) return null;
  const id = salesId?.trim().slice(0, 64);
  const sub = id && /^[\w.@-]+$/.test(id) ? id : DEMO_SALES_ID;
  const name = salesName?.trim().slice(0, 64) || (sub === DEMO_SALES_ID ? 'Demo Sales' : sub);
  return signPromoToken({ sub, name, org: 'demo' }, 8 * 60 * 60);
}

/**
 * The origin we post events to. Must look like an origin, and when
 * PROMO_FRAME_ANCESTORS is set it must be one of those sites, so events
 * (version ids, names) only ever go to a host we allow to embed us.
 */
function allowedParentOrigin(value: string | undefined): string | null {
  const origin = value?.trim().replace(/\/+$/, '') ?? '';
  if (!/^https?:\/\/[^/\s]+$/.test(origin)) return null;
  const allowed = process.env.PROMO_FRAME_ANCESTORS?.trim();
  if (!allowed) return origin;
  return allowed.split(/\s+/).includes(origin) ? origin : null;
}

export default async function PromoEmbedPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const token = params.token?.trim() || demoToken(params.sales_id, params.sales_name);
  const auth = verifyPromoToken(token);

  if (!auth.ok) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 p-8">
        <div className="w-full max-w-md rounded-xl border border-red-200 bg-white p-6 shadow">
          <h1 className="mb-2 text-lg font-semibold text-red-600">Can&apos;t open the design tool</h1>
          <p className="text-sm text-gray-600">{auth.reason}</p>
          <p className="mt-3 text-xs text-gray-400">
            Open this page from the promo site, which signs you in with a short-lived token.
          </p>
        </div>
      </div>
    );
  }

  const productId = params.product_id?.trim() || null;
  const parentOrigin = allowedParentOrigin(params.parent_origin);

  let hostImage: HostProductImage | null = null;
  if (productId && params.product_image_url?.trim()) {
    const checked = checkHostImageUrl(params.product_image_url);
    hostImage = {
      url: checked.ok ? checked.url : null,
      name: params.product_name?.trim().slice(0, 200) || null,
      error: checked.ok ? null : checked.error,
    };
  }

  return (
    <PromoEditorApp token={token!} productId={productId} parentOrigin={parentOrigin} hostImage={hostImage} />
  );
}
