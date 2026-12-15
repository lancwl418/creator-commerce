import { ErpApiError } from '@creator-commerce/shared/erp';
import { authorize, promoError, promoJson } from '@/lib/promo/api';
import { getPromoProductSource } from '@/lib/promo/productSource';

/** GET /api/promo/products/:id — the product's name and main image. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = authorize(req);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  if (!id || id.length > 64) return promoError('invalid product id', 400);

  try {
    const product = await getPromoProductSource().getProduct(id);
    if (!product) return promoError(`Product ${id} not found or has no image`, 404);
    return promoJson({ product });
  } catch (err) {
    const status = err instanceof ErpApiError ? err.status : 500;
    return promoError(err instanceof Error ? err.message : 'product lookup failed', status);
  }
}
