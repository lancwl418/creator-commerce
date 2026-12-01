import { formatOrderNumber, type BulkOrderRow } from '@/lib/types/bulk-order';
import { orderQuantity, orderTitle } from '@/lib/orders/bulk-order';
import { t, type MessageKey } from '@/lib/i18n';
import { faceLabel } from '@/lib/orders/face-label';

export const BULK_STATUS_STYLES: Record<BulkOrderRow['status'], string> = {
  pending_confirmation: 'bg-amber-50 text-amber-700',
  confirmed: 'bg-green-50 text-green-700',
  cancelled: 'bg-gray-100 text-gray-500',
};

export function bulkStatusLabel(status: BulkOrderRow['status']): string {
  return t(`order.status.${status}` as MessageKey);
}

/** 单上的设计文件：单产品单在 design_files，批量单在各条目上；按文件地址去重后统一展示 */
function designGroups(order: BulkOrderRow): BulkOrderRow['design_files'] {
  const all = [...order.design_files, ...order.items.flatMap((item) => item.design_files ?? [])];
  const seen = new Set<string>();
  // 同一个设计在不同颜色上的效果图不同，按「设计文件 + 效果图」去重，各颜色的效果图都留着。
  const key = (file: (typeof all)[number]) => `${file.design_url}|${file.preview_url ?? ''}`;
  return all.filter((file) => !seen.has(key(file)) && seen.add(key(file)));
}

export default function BulkOrderDetail({ order }: { order: BulkOrderRow }) {
  const a = order.shipping_address;
  const designs = designGroups(order);
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-white p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-gray-400">{t(order.order_type === 'blank' ? 'order.type.blank' : 'order.type.designed')} · {new Date(order.created_at).toLocaleString('zh-CN')}</p>
            <h2 className="text-lg font-semibold text-gray-900 mt-1">
              <span className="font-mono mr-2">{formatOrderNumber(order.order_number)}</span>
              {orderTitle(order)}
            </h2>
            {order.product_title && order.items[0]?.supplier_name && (
              <p className="text-xs text-gray-400 mt-0.5">{t('detail.supplier')}：{order.items[0].supplier_name}</p>
            )}
          </div>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${BULK_STATUS_STYLES[order.status]}`}>{bulkStatusLabel(order.status)}</span>
        </div>
        <table className="w-full text-sm mt-4">
          <thead>
            <tr className="border-b border-border text-left text-xs text-gray-500">
              <th className="px-2 py-2 font-medium">SKU</th>
              <th className="px-2 py-2 font-medium">{t('sync.variant.options')}</th>
              <th className="px-2 py-2 font-medium">{t('order.col.unitCost')}</th>
              <th className="px-2 py-2 font-medium">{t('order.col.quantity')}</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, index) => (
              <tr key={`${item.sku_id}-${index}`} className="border-b border-border last:border-0">
                <td className="px-2 py-2 text-gray-800">
                  {item.sku}
                  {(item.faces ?? 0) > 0 && <span className="ml-1.5 rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500">{t('cart.designed', 'zh', { n: item.faces! })}</span>}
                  {!order.product_title && item.product_title && (
                    <span className="block text-xs text-gray-400">{item.product_title}{item.supplier_name ? ` · ${item.supplier_name}` : ''}</span>
                  )}
                </td>
                <td className="px-2 py-2 text-gray-800">{[item.option1, item.option2, item.option3].filter(Boolean).join(' / ')}</td>
                <td className="px-2 py-2 text-gray-800">${Number(item.unit_cost).toFixed(2)}</td>
                <td className="px-2 py-2 text-gray-800">{item.quantity}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="px-2 py-3 text-right text-gray-500">{t('order.quantityTotal', 'zh', { n: orderQuantity(order.items) })}</td>
              <td className="px-2 py-3 font-semibold text-gray-900">${Number(order.subtotal).toFixed(2)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {designs.length > 0 && (
        <div className="rounded-2xl border border-border bg-white p-5">
          <h3 className="text-sm font-semibold text-gray-800 mb-3">{t('order.section.design')}</h3>
          <div className="flex flex-wrap gap-4">
            {designs.map((file) => (
              <div key={`${file.design_url}|${file.preview_url ?? ''}`} className="text-center">
                {file.preview_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={file.preview_url} alt="" className="h-24 w-24 rounded-lg border border-border bg-surface-secondary object-contain p-1" />
                ) : (
                  <div className="h-24 w-24 rounded-lg border border-dashed border-border flex items-center justify-center text-xs text-gray-400">{t('order.upload.noPreview')}</div>
                )}
                <p className="text-xs text-gray-700 mt-1">{faceLabel(file.face)}</p>
                <a href={file.design_url} target="_blank" rel="noopener noreferrer" className="text-xs text-gray-500 underline underline-offset-2">{t('order.upload.designFile')}</a>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="rounded-2xl border border-border bg-white p-5 text-sm">
        <h3 className="text-sm font-semibold text-gray-800 mb-2">{t('order.section.address')}</h3>
        <p className="text-gray-800">{a.name} · {a.phone}</p>
        <p className="text-gray-700">{[a.address1, a.address2, a.city, a.province, a.zip, a.country].filter(Boolean).join(', ')}</p>
        {order.note && <p className="mt-3 text-gray-500">{t('order.field.note')}：{order.note}</p>}
      </div>
    </div>
  );
}
