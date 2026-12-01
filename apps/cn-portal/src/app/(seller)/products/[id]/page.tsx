import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCatalogItem, getListableSkus } from '@/lib/catalog';
import { buildBlankVariants } from '@/lib/products/blank-product';
import { buildSyncVariants } from '@/lib/products/product-sync';
import { getUploadableFaces } from '@/lib/products/print-faces';
import { getProductDetail } from '@/lib/catalog.server';
import { buildProductDetailView } from '@/lib/catalog-detail';
import { loadSupplierSpecs } from '@/lib/queries/supplier-specs';
import { buildSupplierSpecsView } from '@/lib/products/supplier-specs';
import { loadProductContent } from '@/lib/queries/product-content';
import { splitDescription } from '@/lib/products/product-content';
import ProductDetailTabs, { type ProductDetailTab } from '@/components/products/ProductDetailTabs';
import { requireSeller } from '@/lib/sellers/session';
import type { ProductDetailPageProps } from '@/lib/types/catalog';
import { t } from '@/lib/i18n';
import { resolveOptionDimensions } from '@creator-commerce/shared/erp/options';
import { buildQuantityMatrix } from '@/lib/orders/quantity-matrix';
import ProductGallery from '@/components/products/ProductGallery';
import { ProductColorProvider } from '@/components/products/ProductColorContext';
import ProductInformation from '@/components/products/ProductInformation';
import ProductDescription from '@/components/products/ProductDescription';
import ProductSupplierSpecs from '@/components/products/ProductSupplierSpecs';

export const dynamic = 'force-dynamic';

export default async function ProductDetailPage({ params }: ProductDetailPageProps) {
  const { id } = await params;
  const seller = await requireSeller();
  const [{ product, data }, supplierSpecs, storedContent] = await Promise.all([
    getProductDetail(id, seller),
    loadSupplierSpecs(id),
    loadProductContent(id),
  ]);
  if (!product) notFound();
  const item = getCatalogItem(product, data);
  if (!item) notFound();
  const details = buildProductDetailView(product, item, data);
  const listableSkus = getListableSkus(product, data);
  const blankVariants = buildBlankVariants(product, listableSkus);
  const canOrderBlank = blankVariants.length > 0;
  const dimensions = resolveOptionDimensions(product);
  const quickOrderMatrix = buildQuantityMatrix(blankVariants, {
    color: dimensions.find((d) => d.isColor)?.key,
    size: dimensions.find((d) => d.isSize)?.key,
  });
  // 默认选中主图对应的颜色（没有对应的就选第一个），这样色块、主图和数量框说的是同一个颜色。
  const initialColor = (details.colors.find((c) => c.imagePath && c.imagePath === details.images[0]) ?? details.colors[0])?.name ?? null;
  const canOrderDesigned = getUploadableFaces(product).length > 0 && buildSyncVariants(product, listableSkus, 1).length > 0;
  const canOrder = canOrderBlank || canOrderDesigned;
  const colorLocalNames = Object.fromEntries(
    (supplierSpecs?.colors ?? []).flatMap((c) => (c.supplierColorCn ? [[c.erpColor, c.supplierColorCn]] : []))
  );

  // 下半部分按字段分 tab：分字段存的内容优先，没有就现拆 ERP 描述。
  const content = storedContent ?? splitDescription(product.description);
  const specsView = supplierSpecs ? buildSupplierSpecsView(supplierSpecs) : null;
  const hasSupplierSpecs = !!specsView && (!!specsView.season || specsView.crafts.length > 0
    || specsView.printAreas.length > 0 || specsView.sizeSpecs.length > 0);
  const tabs: ProductDetailTab[] = [];
  if (content.overview.length || content.features.length) {
    tabs.push({
      key: 'overview', label: t('detail.tab.overview'),
      content: <div className="space-y-3"><ProductDescription blocks={content.overview} /><ProductDescription blocks={content.features} /></div>,
    });
  }
  if (content.specs.length || hasSupplierSpecs) {
    tabs.push({
      key: 'specs', label: t('detail.tab.specs'),
      content: <div className="space-y-5"><ProductDescription blocks={content.specs} /><ProductSupplierSpecs specs={specsView} /></div>,
    });
  }
  const textTabs = [['sizeFit', content.sizeFit], ['printGuide', content.printGuide], ['care', content.care], ['faq', content.faq]] as const;
  for (const [key, blocks] of textTabs) {
    if (blocks.length) tabs.push({ key, label: t(`detail.tab.${key}`), content: <ProductDescription blocks={blocks} /> });
  }

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      <Link href="/products" className="text-sm text-gray-500 hover:text-gray-800 transition-colors">
        ← {t('detail.back')}
      </Link>
      <ProductColorProvider initialColor={initialColor}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-4">
          <div className="md:sticky md:top-6 md:self-start">
            <ProductGallery images={details.images} name={item.name} />
          </div>
          <ProductInformation details={details} canOrder={canOrder} quickOrderMatrix={quickOrderMatrix} colorLocalNames={colorLocalNames} />
        </div>
      </ProductColorProvider>
      <ProductDetailTabs tabs={tabs} />
    </div>
  );
}
