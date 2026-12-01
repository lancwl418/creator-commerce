import Link from 'next/link';
import { formatCnOrderNumber, type CnOrderItem, type CnOrderRow, type ProductPushPrep } from '@/lib/types/cn-order';
import type { FactoryPushRow } from '@/lib/queries/cn-factory-pushes';
import { OrderStatusActions } from './OrderStatusActions';
import { PushSupplierPanel } from './PushSupplierPanel';
import { FactoryPushPanel } from './FactoryPushPanel';
import { getTranslator } from '@/lib/i18n/server';
import { dateLocale, type Locale, type Translate } from '@/lib/i18n/messages';

const STATUS_STYLES: Record<CnOrderRow['status'], string> = {
  pending_confirmation: 'bg-warning-50 text-warning-600',
  confirmed: 'bg-success-50 text-success-600',
  cancelled: 'bg-gray-100 text-gray-500',
};

function orderTitle(order: CnOrderRow, t: Translate): string {
  if (order.product_title) return order.product_title;
  const titles = [...new Set(order.items.map((item) => item.product_title).filter(Boolean))];
  if (titles.length <= 1) return titles[0] ?? t('cnOrders.fallbackTitle');
  return t('cnOrders.moreProducts', { first: titles[0] ?? '', count: titles.length - 1, total: titles.length });
}

function formatDate(value: string, locale: Locale): string {
  return new Date(value).toLocaleString(dateLocale(locale), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** 单上的设计文件：单产品单在 design_files，批量单在各条目上；按文件地址去重 */
function designGroups(order: CnOrderRow): CnOrderRow['design_files'] {
  const all = [...order.design_files, ...order.items.flatMap((item) => item.design_files ?? [])];
  const seen = new Set<string>();
  // 同一个设计在不同颜色上的效果图不同，按「设计文件 + 效果图」去重，各颜色的效果图都留着。
  const key = (file: (typeof all)[number]) => `${file.design_url}|${file.preview_url ?? ''}`;
  return all.filter((file) => !seen.has(key(file)) && seen.add(key(file)));
}

/**
 * 条目的实际推送工厂（真实工厂名）：运营改选优先，否则产品默认供应商。
 * 有比价数据（pushPrep）时从 ERP 报价取真名；没有时退回快照（可能是卖家侧昵称）。
 */
function itemFactory(order: CnOrderRow, item: CnOrderItem, prep?: ProductPushPrep[]): string | null {
  const productId = item.erp_product_id ?? order.erp_product_id;
  if (productId) {
    const productPrep = prep?.find((p) => p.erpProductId === productId);
    const option =
      productPrep?.options.find((o) => o.quoteId === productPrep.selectedQuoteId) ??
      productPrep?.options.find((o) => o.isMain);
    if (option) return option.name;
    const override = order.push_suppliers?.[productId]?.supplier_name;
    if (override) return override;
  }
  return item.supplier_name || null;
}

/** 一张采购单的完整卡片：列表和详情页共用；linkToDetail 时单号/标题链到详情 */
export async function CnOrderCard({
  order,
  pushPrep,
  pushes = [],
  linkToDetail = false,
}: {
  order: CnOrderRow;
  pushPrep?: ProductPushPrep[];
  pushes?: FactoryPushRow[];
  linkToDetail?: boolean;
}) {
  const { locale, t } = await getTranslator();
  const a = order.shipping_address;
  const quantity = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const heading = (
    <>
      <span className="font-mono text-sm font-semibold text-primary-700">{formatCnOrderNumber(order.order_number)}</span>
      <h3 className="font-semibold text-gray-900">{orderTitle(order, t)}</h3>
    </>
  );
  return (
    <div className="rounded-2xl border border-border-light bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            {linkToDetail ? (
              <Link href={`/dashboard/cn-orders/${order.id}`} className="flex items-center gap-2 hover:underline">
                {heading}
              </Link>
            ) : (
              heading
            )}
            <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[order.status]}`}>{t(`cnOrders.status.${order.status}`)}</span>
            <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{order.order_type === 'blank' ? t('cnOrders.type.blank') : t('cnOrders.type.designed')}</span>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            {formatDate(order.created_at, locale)} · {order.creators?.company_name || order.creators?.email || t('cnOrders.unknownSeller')}
            {order.creators?.contact_name && ` · ${order.creators.contact_name} ${order.creators.phone}`}
            {order.erp_product_id && (
              <>
                {' · ERP '}
                <span className="font-mono select-all">{pushPrep?.[0]?.erpItemNo ?? order.erp_product_id}</span>
              </>
            )}
          </p>
        </div>
        <OrderStatusActions orderId={order.id} status={order.status} />
      </div>

      <table className="w-full text-sm mt-4">
        <thead>
          <tr className="border-b border-border-light text-left text-xs text-gray-500">
            <th className="px-2 py-1.5 font-medium">{t('cnOrders.col.sku')}</th>
            <th className="px-2 py-1.5 font-medium">{t('cnOrders.col.options')}</th>
            <th className="px-2 py-1.5 font-medium">{t('cnOrders.col.factory')}</th>
            <th className="px-2 py-1.5 font-medium">{t('cnOrders.col.unit')}</th>
            <th className="px-2 py-1.5 font-medium">{t('cnOrders.col.qty')}</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item, index) => (
            <tr key={`${item.sku_id}-${index}`} className="border-b border-border-light last:border-0">
              <td className="px-2 py-1.5 text-gray-800">
                {item.sku}
                {(item.faces ?? 0) > 0 && <span className="ml-1.5 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500">{t('cnOrders.designedFaces', { faces: item.faces ?? 0 })}</span>}
                {!order.product_title && item.product_title && (
                  <span className="block text-xs text-gray-400">
                    {item.product_title}
                    {item.erp_product_id && (
                      <>
                        {' · ERP '}
                        <span className="font-mono select-all">
                          {pushPrep?.find((p) => p.erpProductId === item.erp_product_id)?.erpItemNo ?? item.erp_product_id}
                        </span>
                      </>
                    )}
                  </span>
                )}
              </td>
              <td className="px-2 py-1.5 text-gray-800">{[item.option1, item.option2, item.option3].filter(Boolean).join(' / ')}</td>
              <td className="px-2 py-1.5 text-gray-800">{itemFactory(order, item, pushPrep) ?? '—'}</td>
              <td className="px-2 py-1.5 text-gray-800">${Number(item.unit_cost).toFixed(2)}</td>
              <td className="px-2 py-1.5 text-gray-800">{item.quantity}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4} className="px-2 py-2 text-right text-gray-500">{t('cnOrders.pieces', { count: quantity })}</td>
            <td className="px-2 py-2 font-semibold text-gray-900">${Number(order.subtotal).toFixed(2)} {order.currency}</td>
          </tr>
        </tfoot>
      </table>

      {pushPrep && pushPrep.length > 0 && <PushSupplierPanel orderId={order.id} products={pushPrep} />}
      <FactoryPushPanel orderId={order.id} pushes={pushes} canPush={order.status === 'confirmed'} />

      <div className="mt-3 text-sm text-gray-700">
        <span className="text-gray-400">{t('cnOrders.shipTo')}</span>
        {a.name} · {a.phone} · {[a.address1, a.address2, a.city, a.province, a.zip, a.country].filter(Boolean).join(', ')}
      </div>
      {designGroups(order).length > 0 && (
        <div className="mt-3 flex flex-wrap gap-3">
          {designGroups(order).map((file) => (
            <div key={`${file.design_url}|${file.preview_url ?? ''}`} className="text-center">
              {file.preview_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={file.preview_url} alt="" className="h-20 w-20 rounded-lg border border-border-light object-contain p-1" />
              ) : (
                <div className="h-20 w-20 rounded-lg border border-dashed border-border-light flex items-center justify-center text-[11px] text-gray-400">{t('cnOrders.noPreview')}</div>
              )}
              <p className="text-xs text-gray-600 mt-1">{file.face}</p>
              <a href={file.design_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary-600 underline">{t('cnOrders.designFile')}</a>
            </div>
          ))}
        </div>
      )}
      {order.note && <p className="mt-1 text-sm text-gray-500">{t('cnOrders.note', { note: order.note })}</p>}
      {order.erp_order_id && <p className="mt-1 text-xs text-gray-400">{t('cnOrders.erpOrder', { id: order.erp_order_id })}</p>}
    </div>
  );
}
