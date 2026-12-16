import PromoEditorApp from '@/components/promo/PromoEditorApp';
import { verifyPromoToken } from '@/lib/promo/token';

/**
 * Promo design editor, opened by the promo site in an iframe:
 *
 *   /embed/promo?token=<signed JWT>&product_id=<id>&parent_origin=<host origin>
 *
 * product_id is optional: without it the rep starts from their own image.
 * See design-engine/docs/promo-embed.md.
 */

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ token?: string; product_id?: string; parent_origin?: string }>;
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
  const auth = verifyPromoToken(params.token);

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

  return <PromoEditorApp token={params.token!} productId={productId} parentOrigin={parentOrigin} />;
}
