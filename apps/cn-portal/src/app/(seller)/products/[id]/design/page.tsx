import { notFound } from 'next/navigation';
import { getCatalogItem } from '@/lib/catalog';
import { getProductDetail } from '@/lib/catalog.server';
import { buildEmbeddedEditorUrl, getDesignEngineUrl } from '@/lib/design-engine';
import { cacheProductsForEditor } from '@/lib/products-cache';
import { ERP_TEMPLATE_PREFIX } from '@/lib/products/blank-product';
import { getRequestOrigin } from '@/lib/request-origin';
import { requireSeller } from '@/lib/sellers/session';
import type { SyncPageProps } from '@/lib/types/product';
import { t } from '@/lib/i18n';
import DesignEditorFrame from '@/components/products/design/DesignEditorFrame';

export const dynamic = 'force-dynamic';

/** 「开始设计」：把 ERP 产品交给 Design Engine，保存后建产品草稿，默认进入填数量加入批量单。 */
export default async function DesignPage({ params, searchParams }: SyncPageProps & { searchParams: Promise<{ intent?: string }> }) {
  const [{ id }, { intent }] = await Promise.all([params, searchParams]);
  const seller = await requireSeller();
  const { product, data } = await getProductDetail(id, seller);
  if (!product || !getCatalogItem(product, data)) notFound();

  const origin = await getRequestOrigin();
  const editorUrl = buildEmbeddedEditorUrl(`${ERP_TEMPLATE_PREFIX}${product.id}`, cacheProductsForEditor([product]), origin);

  return (
    <div className="max-w-7xl mx-auto px-6 py-6">
      <h1 className="sr-only">{t('design.title')}</h1>
      <DesignEditorFrame
        creatorId={seller.id}
        editorUrl={editorUrl}
        engineOrigin={new URL(getDesignEngineUrl()).origin}
        backHref={`/products/${id}`}
        intent={intent === 'order' || intent === 'sync' ? intent : 'bulk'}
      />
    </div>
  );
}
