import { erpConfigFromEnv, findProductById } from '@creator-commerce/shared/erp';
import type { ErpProduct } from '@creator-commerce/shared/erp/types';
import { resolveErpImageUrl } from '@/lib/erpImageUrl';
import type { PromoProduct } from './types';

/**
 * Where the promo editor gets products from.
 *
 * The promo product library isn't decided yet, so the editor talks to this
 * interface only. Today it is backed by our ERP for testing. To switch, add
 * another implementation (e.g. one that calls the promo site's own product
 * API) and select it with PROMO_PRODUCT_SOURCE. Nothing else changes: the
 * editor only needs an id, a name and one main image.
 */
export interface PromoProductSource {
  readonly name: string;
  getProduct(id: string): Promise<PromoProduct | null>;
}

/** Our ERP (same client and image proxy the POD editor already uses). */
class ErpPromoProductSource implements PromoProductSource {
  readonly name = 'erp';

  async getProduct(id: string): Promise<PromoProduct | null> {
    const product = await findProductById(erpConfigFromEnv(), id);
    if (!product) return null;
    const imagePath = mainImagePath(product);
    if (!imagePath) return null;
    return {
      id: String(product.id),
      source: this.name,
      name: product.itemEnName || product.itemCnName || product.title || `Product ${id}`,
      code: product.itemNo || null,
      imageUrl: resolveErpImageUrl(imagePath),
    };
  }
}

/** The product's front ("首图"): mainPic, else the image flagged main, else the first. */
function mainImagePath(product: ErpProduct): string | null {
  if (product.mainPic) return product.mainPic;
  const images = product.prodImageList ?? [];
  const main = images.find((img) => img.isMain === 1) ?? images[0];
  return main?.picSrc || null;
}

const SOURCES: Record<string, () => PromoProductSource> = {
  erp: () => new ErpPromoProductSource(),
};

export function getPromoProductSource(): PromoProductSource {
  const key = (process.env.PROMO_PRODUCT_SOURCE || 'erp').toLowerCase();
  const factory = SOURCES[key];
  if (!factory) throw new Error(`Unknown PROMO_PRODUCT_SOURCE: ${key}`);
  return factory();
}
