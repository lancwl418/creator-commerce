import Link from 'next/link';
import { notFound } from 'next/navigation';
import { resolveOptionDimensions } from '@creator-commerce/shared/erp/options';
import { getListableSkus } from '@/lib/catalog';
import { getCreatedProductDetail } from '@/lib/catalog.server';
import { addDesignedProductToCart } from '@/lib/cart/actions';
import { buildQuantityMatrix } from '@/lib/orders/quantity-matrix';
import { ERP_TEMPLATE_PREFIX } from '@/lib/products/blank-product';
import { buildSyncVariants } from '@/lib/products/product-sync';
import { getDesignPlacements, getMyProduct } from '@/lib/queries/my-products';
import { requireSeller } from '@/lib/sellers/session';
import type { SyncPageProps } from '@/lib/types/product';
import { t } from '@/lib/i18n';
import { ProductColorProvider } from '@/components/products/ProductColorContext';
import ProductColorPicker from '@/components/products/ProductColorPicker';
import ProductQuickOrder from '@/components/products/ProductQuickOrder';
import DesignedPreview from '@/components/products/design/DesignedPreview';

export const dynamic = 'force-dynamic';

/** 设计保存后的下一步：给设计好的产品填各颜色、尺码的数量，加入批量单。 */
export default async function DesignedBulkPage({ params }: SyncPageProps) {
  const { id } = await params;
  const seller = await requireSeller();
  const row = await getMyProduct(seller.id, id);
  if (!row) notFound();
  const [{ product, data }, placements] = await Promise.all([
    getCreatedProductDetail((row.product_template_id ?? '').replace(ERP_TEMPLATE_PREFIX, '')),
    getDesignPlacements(row.id, row.design_artwork_urls),
  ]);
  if (!product) notFound();

  const variants = buildSyncVariants(product, getListableSkus(product, data), 1);
  const dimensions = resolveOptionDimensions(product);
  const matrix = buildQuantityMatrix(variants, {
    color: dimensions.find((d) => d.isColor)?.key,
    size: dimensions.find((d) => d.isSize)?.key,
  });
  const colors = (matrix?.rows ?? []).flatMap((r) => (r.color != null ? [{ name: r.color, hex: null, imagePath: r.image }] : []));
  const preview = row.preview_urls?.[0] ?? null;

  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <Link href="/my-products" className="text-sm text-gray-500 hover:text-gray-800 transition-colors">← {t('nav.myProducts')}</Link>
      <h1 className="text-xl font-bold text-gray-900 mt-3">{t('quickOrder.designedTitle')}</h1>
      <p className="text-sm text-gray-500 mt-1">{t('quickOrder.designedSubtitle')}</p>

      {/* 颜色选择（右）和效果图（左）共用同一个选中颜色：切颜色时效果图跟着换底图 */}
      <ProductColorProvider initialColor={colors[0]?.name ?? null} initialImage={colors[0]?.imagePath ?? null}>
        <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-[18rem_1fr]">
          <div>
            <DesignedPreview
              placements={placements}
              fallbackUrl={preview}
              variantPreviews={row.variant_preview_urls}
              defaultImagePath={colors[0]?.imagePath ?? product.mainPic ?? null}
            />
            <p className="mt-2 text-sm font-medium text-gray-900">{row.title}</p>
          </div>

          {matrix ? (
            <div>
              <ProductColorPicker colors={colors} />
              <ProductQuickOrder
                matrix={matrix}
                hiddenFields={{ productId: row.id }}
                action={addDesignedProductToCart}
                priceLabel={t('quickOrder.designedUnitPrice')}
                note={t('quickOrder.designedNote')}
              />
            </div>
          ) : (
            // 没有可下单的价格，或规格排不成「颜色 × 尺码」：退回线下手工单。
            <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
              <p>{t(variants.length === 0 ? 'sync.noPricedVariants' : 'actions.order.hint')}</p>
              {variants.length > 0 && (
                <Link href={`/my-products/${row.id}/order`} className="mt-3 inline-block rounded-lg border border-gray-900 px-4 py-2 font-semibold text-gray-900 hover:bg-gray-50">
                  {t('actions.order.start')}
                </Link>
              )}
            </div>
          )}
        </div>
      </ProductColorProvider>
    </div>
  );
}
