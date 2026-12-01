import { Fragment } from 'react';
import type { ProductDetailView } from '@/lib/types/catalog';
import { t } from '@/lib/i18n';
import ProductActions from './ProductActions';
import ProductColorPicker from './ProductColorPicker';
import ProductPriceSummary from './ProductPriceSummary';
import ProductQuickOrder from './ProductQuickOrder';
import type { QuantityMatrix } from '@/lib/orders/quantity-matrix';
import MoqHint from './MoqHint';

interface ProductInformationProps {
  details: ProductDetailView;
  canOrder: boolean;
  /** 页内批量下单的数量表（白板可下单且排得成「颜色 × 尺码」时才有） */
  quickOrderMatrix?: QuantityMatrix | null;
  /** 颜色名 → 供应商的中文色名 */
  colorLocalNames?: Record<string, string>;
}

export default function ProductInformation({ details, canOrder, quickOrderMatrix, colorLocalNames }: ProductInformationProps) {
  const { item } = details;
  const { moqQty } = item;
  return (
    <div>
      {/* 产品名英文原文 */}
      <h1 className="text-xl font-bold text-gray-900">
        {item.name}
      </h1>
      <p className="text-xs text-gray-400 mt-1">{item.itemNo}</p>

      {/* 颜色选项：点选后左侧主图切到该颜色 */}
      <ProductColorPicker colors={details.colors} localNames={colorLocalNames} />

      {/* 报价只在这一处：价格明细（空白件 + 各工艺印花价） */}
      <ProductPriceSummary tables={details.priceTables} />
      {/* 页内批量下单：选颜色 → 填各尺码数量 → 加入批量单 */}
      {quickOrderMatrix && (
        <ProductQuickOrder
          matrix={quickOrderMatrix}
          hiddenFields={{ erpProductId: item.id }}
          priceLabel={t('quickOrder.unitPrice')}
          note={t('quickOrder.blankOnly')}
        />
      )}
      <MoqHint quantity={moqQty} className="mt-2 px-2.5 py-1 text-xs" />

      {/* 设计 / 线下手工单 */}
      <ProductActions productId={item.id} canOrder={canOrder} />

      {/* 其他信息：供应商、其余属性、生产周期、发货地 */}
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {item.supplierName && (
          <>
            <dt className="text-gray-500">{t('detail.supplier')}</dt>
            <dd className="text-gray-800">{item.supplierName}</dd>
          </>
        )}
        {details.attributes.map((attribute) => (
          <Fragment key={attribute.label}>
            <dt className="text-gray-500">{attribute.label}</dt>
            <dd className="text-gray-800">{attribute.value}</dd>
          </Fragment>
        ))}
        {details.productionTime != null && details.productionTime !== '' && (
          <>
            <dt className="text-gray-500">{t('detail.productionTime')}</dt>
            <dd className="text-gray-800">{String(details.productionTime)}</dd>
          </>
        )}
        {details.shipFrom && (
          <>
            <dt className="text-gray-500">{t('detail.shipFrom')}</dt>
            <dd className="text-gray-800">
              {details.shipFrom}
              <span className="ml-2 text-[11px] text-gray-400">{t('detail.shipFromNote')}</span>
            </dd>
          </>
        )}
      </dl>
    </div>
  );
}
