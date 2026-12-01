'use client';

import type { DesignPlacements } from '@/lib/products/design-placement';
import { erpImage } from '@/lib/image';
import { t } from '@/lib/i18n';
import { useProductColor } from '../ProductColorContext';

interface DesignedPreviewProps {
  /** 图案摆放；没有（没放图案就保存）时只显示保存时的预览图 */
  placements: DesignPlacements | null;
  /** 保存时的预览图（没有摆放数据或没有该颜色的产品图时兜底） */
  fallbackUrl: string | null;
  /** 颜色名 → 已合成的效果图（有的话直接用） */
  variantPreviews?: Record<string, string> | null;
  /** 没选颜色时用的产品图（ERP 原始路径） */
  defaultImagePath: string | null;
}

/**
 * 设计效果图：把图案按保存的位置叠在当前颜色的产品图上，切颜色立刻变，不等服务器合成。
 * 摆放规则与服务端合成一致（底图铺满正方形画布，图层按画布百分比定位）。
 */
export default function DesignedPreview({ placements, fallbackUrl, variantPreviews, defaultImagePath }: DesignedPreviewProps) {
  const { selectedColor, activeImage } = useProductColor();
  const ready = selectedColor ? variantPreviews?.[selectedColor] : null;
  const basePath = activeImage ?? defaultImagePath;
  const frame = 'aspect-square rounded-2xl border border-border bg-white overflow-hidden';

  if (ready || !placements || !basePath) {
    const url = ready ?? fallbackUrl;
    return (
      <div className={`${frame} flex items-center justify-center`}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- 效果图在 R2，直接显示
          <img src={url} alt="" className="h-full w-full object-contain" />
        ) : (
          <span className="text-gray-300">{t('image.empty')}</span>
        )}
      </div>
    );
  }

  const { mockupWidth, mockupHeight, layers } = placements;
  const pct = (value: number, total: number) => `${(value / total) * 100}%`;
  return (
    <div className={`${frame} relative`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 走 R2 缓存的缩略图，不用 Next 优化器 */}
      <img key={basePath} src={erpImage(basePath, 900)!} alt="" className="absolute inset-0 h-full w-full object-cover" />
      {layers.map((layer, index) => (
        // eslint-disable-next-line @next/next/no-img-element -- 图案在 R2，直接显示
        <img
          key={index}
          src={layer.src}
          alt=""
          className="absolute max-w-none"
          style={{
            left: pct(layer.x, mockupWidth),
            top: pct(layer.y, mockupHeight),
            width: pct(layer.width, mockupWidth),
            height: pct(layer.height, mockupHeight),
            opacity: layer.opacity,
            transformOrigin: 'top left',
            transform: `rotate(${layer.rotation}deg) scale(${layer.flipX ? -1 : 1}, ${layer.flipY ? -1 : 1})`,
          }}
        />
      ))}
    </div>
  );
}
