'use client';

import { useActionState, useState } from 'react';
import type { QuantityMatrix } from '@/lib/orders/quantity-matrix';
import type { BulkOrderFormState } from '@/lib/types/bulk-order';
import { addToCart } from '@/lib/cart/actions';
import { t } from '@/lib/i18n';
import AuthFormStatus from '@/components/auth/AuthFormStatus';
import { useProductColor } from './ProductColorContext';

type QuickOrderAction = (state: BulkOrderFormState, form: FormData) => Promise<BulkOrderFormState>;

interface ProductQuickOrderProps {
  /** 可下单的 variant，按「颜色一行 × 尺码一列」排好 */
  matrix: QuantityMatrix;
  /** 随表单提交的隐藏字段（产品页：erpProductId；设计器产品：productId） */
  hiddenFields: Record<string, string>;
  /** 提交动作，默认是白板加入批量单 */
  action?: QuickOrderAction;
  /** 单价的说明文字，如「白板单价」 */
  priceLabel: string;
  /** 面板底部的补充说明 */
  note?: string;
}

const INITIAL_STATE: BulkOrderFormState = {};

function toQuantity(value: string | undefined): number {
  return Math.max(0, Math.floor(Number(value) || 0));
}

/**
 * 产品页内的批量下单：选颜色（页面上方的色块）→ 填该颜色各尺码的数量 → 加入批量单。
 * 换颜色时已填的数量保留，可以多个颜色一起加入。金额以服务端计算为准。
 * 产品页（白板）和设计器产品的加单页共用，差别只在提交动作和单价说明。
 */
export default function ProductQuickOrder({ matrix, hiddenFields, action = addToCart, priceLabel, note }: ProductQuickOrderProps) {
  const [state, formAction, pending] = useActionState(action, INITIAL_STATE);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const { selectedColor, selectColor } = useProductColor();

  const activeRow = matrix.rows.find((row) => row.color === selectedColor) ?? matrix.rows[0];
  const variants = matrix.rows.flatMap((row) => row.cells.filter((cell) => cell !== null));
  const quantityOf = (skuId: string) => toQuantity(quantities[skuId]);
  const totalQuantity = variants.reduce((sum, v) => sum + quantityOf(v.skuId), 0);
  const subtotal = variants.reduce((sum, v) => sum + quantityOf(v.skuId) * v.cost, 0);
  const uniformPrice = new Set(variants.map((v) => v.cost)).size === 1 ? variants[0].cost : null;
  const rowQuantity = (row: QuantityMatrix['rows'][number]) =>
    row.cells.reduce((sum, cell) => sum + (cell ? quantityOf(cell.skuId) : 0), 0);
  const filledRows = matrix.rows.filter((row) => rowQuantity(row) > 0);
  const hasColors = matrix.rows.length > 1 || matrix.rows[0].color != null;

  return (
    <form action={formAction} className="mt-5 rounded-xl border border-border bg-white">
      {Object.entries(hiddenFields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {/* 其他颜色已填的数量随表单一起提交 */}
      {variants
        .filter((v) => !activeRow.cells.includes(v) && quantityOf(v.skuId) > 0)
        .map((v) => <input key={v.skuId} type="hidden" name={`qty:${v.skuId}`} value={quantityOf(v.skuId)} />)}

      <div className="flex items-baseline justify-between gap-3 border-b border-border px-4 py-2.5">
        <h2 className="text-sm font-semibold text-gray-800">{t('quickOrder.title')}</h2>
        {uniformPrice != null && (
          <p className="text-xs text-gray-500">
            {priceLabel} <span className="font-semibold text-gray-900">${uniformPrice.toFixed(2)}</span>
          </p>
        )}
      </div>

      <div className="px-4 py-3">
        <p className="text-sm font-medium text-gray-800">
          {activeRow.color != null
            ? t('quickOrder.enterQuantity', 'zh', { color: activeRow.color })
            : t('quickOrder.enterQuantityNoColor')}
        </p>
        <div className="mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(2.9rem,1fr))] gap-x-1.5 gap-y-3">
          {activeRow.cells.map((cell, index) => {
            if (!cell) return null;
            const filled = quantityOf(cell.skuId) > 0;
            return (
              <label key={cell.skuId} className="text-center">
                <input
                  name={`qty:${cell.skuId}`} type="number" min="0" step="1" inputMode="numeric" placeholder="0"
                  value={quantities[cell.skuId] ?? ''} title={cell.sku}
                  onChange={(event) => setQuantities((prev) => ({ ...prev, [cell.skuId]: event.target.value }))}
                  className={`w-full rounded-lg border px-1 py-1.5 text-center text-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none focus:outline-none focus:ring-2 focus:ring-brand-500/60 focus:border-brand-500 ${
                    filled ? 'border-gray-900 font-semibold text-gray-900' : 'border-border'
                  }`}
                />
                <span className="mt-1 block text-xs text-gray-600">{matrix.sizes[index]}</span>
                {uniformPrice == null && <span className="block text-[11px] text-gray-400">${cell.cost.toFixed(2)}</span>}
              </label>
            );
          })}
        </div>

        {hasColors && matrix.rows.length > 1 && (
          <p className="mt-3 text-[11px] text-gray-400">{t('quickOrder.mixHint')}</p>
        )}
        {hasColors && filledRows.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {filledRows.map((row) => (
              <li key={row.color ?? ''}>
                <button
                  type="button"
                  onClick={() => row.color != null && selectColor(row.color, row.image)}
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${
                    row === activeRow ? 'border-gray-900 text-gray-900' : 'border-border text-gray-600 hover:border-gray-400'
                  }`}
                >
                  {row.color} × {rowQuantity(row)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
        <p className="text-sm text-gray-500">
          {t('quickOrder.total')}{' '}
          <span className="text-gray-800">{t('order.quantityTotal', 'zh', { n: totalQuantity })}</span>
          <span className="ml-2 text-base font-semibold text-gray-900">${subtotal.toFixed(2)}</span>
        </p>
        <button
          type="submit" disabled={pending || totalQuantity === 0}
          className="rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-gray-900 shadow-sm transition-all hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? t('cart.adding') : t('cart.add')}
        </button>
      </div>
      <div className="px-4 pb-3">
        <AuthFormStatus state={state} />
        {note && <p className="text-[11px] text-gray-400">{note}</p>}
      </div>
    </form>
  );
}
