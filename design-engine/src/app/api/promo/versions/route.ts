import { authorize, promoError, promoJson } from '@/lib/promo/api';
import { persistDataUrl, persistDesignImages, unwrapProxy } from '@/lib/promo/assets';
import { getPromoProductSource } from '@/lib/promo/productSource';
import { getPromoVersionStore } from '@/lib/promo/versionStore';
import type { PromoBaseType } from '@/lib/promo/types';

const MAX_NAME = 200;

/**
 * GET /api/promo/versions?base=product&product_id=123&q=acme
 * GET /api/promo/versions?base=custom&q=acme
 *
 * Lists the calling rep's own versions, newest first.
 */
export async function GET(req: Request) {
  const auth = authorize(req);
  if (!auth.ok) return auth.response;

  const url = new URL(req.url);
  const baseType = url.searchParams.get('base') === 'custom' ? 'custom' : 'product';
  const productId = url.searchParams.get('product_id');
  if (baseType === 'product' && !productId) return promoError('product_id required', 400);

  try {
    const versions = await getPromoVersionStore().list(auth.owner, {
      baseType,
      productSource: baseType === 'product' ? getPromoProductSource().name : null,
      productId: baseType === 'product' ? productId : null,
      q: url.searchParams.get('q')?.slice(0, 100) ?? undefined,
    });
    return promoJson({ versions });
  } catch (err) {
    return promoError(err instanceof Error ? err.message : 'list failed', 500);
  }
}

interface CreateBody {
  name?: unknown;
  baseType?: unknown;
  productId?: unknown;
  baseImageUrl?: unknown;
  baseWidth?: unknown;
  baseHeight?: unknown;
  design?: unknown;
  thumbnail?: unknown;
}

/** POST /api/promo/versions — save the canvas as a new named version. */
export async function POST(req: Request) {
  const auth = authorize(req);
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => null)) as CreateBody | null;
  if (!body) return promoError('JSON body required', 400);

  const name = typeof body.name === 'string' ? body.name.trim().slice(0, MAX_NAME) : '';
  if (!name) return promoError('name required', 400);

  const baseType: PromoBaseType = body.baseType === 'custom' ? 'custom' : 'product';
  const productId = typeof body.productId === 'string' && body.productId ? body.productId.slice(0, 64) : null;
  if (baseType === 'product' && !productId) return promoError('productId required', 400);

  const baseImageUrl =
    baseType === 'custom' && typeof body.baseImageUrl === 'string' ? unwrapProxy(body.baseImageUrl) : null;
  if (baseType === 'custom' && !baseImageUrl) return promoError('baseImageUrl required', 400);
  if (baseImageUrl && !/^(https:\/\/|data:image\/)/.test(baseImageUrl)) {
    return promoError('baseImageUrl must be an uploaded image', 400);
  }

  if (!body.design || typeof body.design !== 'object') return promoError('design required', 400);

  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);

  try {
    const [design, thumbnailUrl] = await Promise.all([
      persistDesignImages(body.design),
      persistDataUrl(typeof body.thumbnail === 'string' ? body.thumbnail : null, 'thumbs'),
    ]);
    const version = await getPromoVersionStore().create(auth.owner, {
      name,
      baseType,
      productSource: baseType === 'product' ? getPromoProductSource().name : null,
      productId: baseType === 'product' ? productId : null,
      baseImageUrl,
      baseWidth: baseType === 'custom' ? num(body.baseWidth) : null,
      baseHeight: baseType === 'custom' ? num(body.baseHeight) : null,
      design,
      thumbnailUrl,
    });
    return promoJson({ version }, 201);
  } catch (err) {
    return promoError(err instanceof Error ? err.message : 'save failed', 500);
  }
}
