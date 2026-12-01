'use client';

import type { ProductColorOption } from '@/lib/types/catalog';
import { erpImage } from '@/lib/image';
import { t } from '@/lib/i18n';
import { useProductColor } from './ProductColorContext';

interface ProductColorPickerProps {
  colors: ProductColorOption[];
  /** 颜色名 → 供应商的中文色名（有对照的才有） */
  localNames?: Record<string, string>;
}

/** 标题下方的颜色选项：每个颜色一个色块（优先用该色的产品图，没有图时用色值），点选后主图切到该颜色。 */
export default function ProductColorPicker({ colors, localNames = {} }: ProductColorPickerProps) {
  const { selectedColor, selectColor } = useProductColor();
  if (colors.length === 0) return null;
  const selectedLocalName = selectedColor ? localNames[selectedColor] : null;

  return (
    <div className="mt-4">
      <p className="text-sm">
        <span className="text-gray-500">{t('detail.color')}：</span>
        {selectedColor ? (
          <span className="font-medium text-gray-900">
            {selectedColor}
            {selectedLocalName && <span className="font-normal text-gray-500">（{selectedLocalName}）</span>}
          </span>
        ) : (
          <span className="text-gray-500">{t('detail.colorCount', 'zh', { n: colors.length })}</span>
        )}
      </p>
      <ul className="flex flex-wrap gap-2 mt-2">
        {colors.map((color) => {
          const selected = color.name === selectedColor;
          const thumb = erpImage(color.imagePath, 128);
          return (
            <li key={color.name}>
              <button
                type="button"
                title={localNames[color.name] ? `${color.name}（${localNames[color.name]}）` : color.name}
                aria-label={color.name}
                aria-pressed={selected}
                onClick={() => selectColor(color.name, color.imagePath)}
                className={`block h-12 w-12 overflow-hidden rounded-lg border bg-white transition-shadow ${
                  selected ? 'border-gray-900 ring-1 ring-gray-900' : 'border-border hover:border-gray-400'
                }`}
              >
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element -- 走 R2 缓存的缩略图，不用 Next 优化器
                  <img src={thumb} alt="" width={48} height={48} loading="lazy" className="h-full w-full object-contain p-0.5" />
                ) : color.hex ? (
                  <span className="block h-full w-full" style={{ backgroundColor: color.hex }} />
                ) : (
                  <span className="flex h-full w-full items-center justify-center px-0.5 text-[10px] leading-tight text-gray-500">
                    {color.name}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
