import Link from 'next/link';
import { t } from '@/lib/i18n';

/**
 * 产品页的另外两个入口（批量下单在上方的面板里）：
 * - 设计：/products/[id]/design，嵌入 Design Engine（与 Creator Portal 同一流程），保存后建产品草稿；
 * - 线下手工单：/products/[id]/order，上传设计（可选）、填收货地址，提交后由运营人工确认。
 */
export default function ProductActions({ productId, canOrder }: { productId: string; canOrder: boolean }) {
  return (
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-border bg-white px-4 py-3">
        <p className="text-sm font-semibold text-gray-800">{t('actions.design.title')}</p>
        <p className="mt-1 text-xs text-gray-400">{t('actions.design.hint')}</p>
        <Link href={`/products/${productId}/design`}
          className="mt-2.5 inline-block rounded-lg border border-gray-900 px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50 transition-colors">
          {t('actions.sync.design')}
        </Link>
      </div>
      <div className="rounded-xl border border-border bg-white px-4 py-3">
        <p className="text-sm font-semibold text-gray-800">{t('actions.order.title')}</p>
        <p className="mt-1 text-xs text-gray-400">{t('actions.order.hint')}</p>
        {canOrder ? (
          <Link href={`/products/${productId}/order`}
            className="mt-2.5 inline-block rounded-lg border border-gray-900 px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50 transition-colors">
            {t('actions.order.start')}
          </Link>
        ) : (
          <span className="mt-2.5 inline-block rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-400" title={t('actions.order.unavailable')}>
            {t('actions.order.start')}
          </span>
        )}
      </div>
    </div>
  );
}
