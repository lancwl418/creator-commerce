// 设计器保存的图层位置 → 效果图上的摆放。页面叠图（CSS）和服务端合成（sharp）共用同一份计算，
// 保证「页面上看到的」和「订单里存的效果图」一致。纯函数，没有运行时依赖。

/** product_configurations.layers 里用到的字段（图层由设计器定义，这里只取摆放需要的） */
export interface DesignLayerInput {
  type?: string;
  visible?: boolean;
  opacity?: number;
  data?: { type?: string; src?: string };
  transform?: {
    x?: number; y?: number; width?: number; height?: number;
    scaleX?: number; scaleY?: number; rotation?: number; flipX?: boolean; flipY?: boolean;
  };
}

/** 一个图案图层在底图（mockup）坐标系里的位置，单位是底图像素 */
export interface DesignPlacement {
  /** 图案的公网地址 */
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 顺时针角度，绕左上角 (x, y) 旋转（与设计器一致） */
  rotation: number;
  opacity: number;
  flipX: boolean;
  flipY: boolean;
}

export interface DesignPlacements {
  mockupWidth: number;
  mockupHeight: number;
  layers: DesignPlacement[];
}

/**
 * 把保存的图层整理成摆放数据。图层里的图片是 data: URL（很大，不下发到浏览器），
 * 按顺序换成保存时已上传的图案地址（design_artwork_urls 与图片图层一一对应）。
 * 没有底图尺寸或没有可见的图片图层时返回 null。
 */
export function buildDesignPlacements(
  layers: DesignLayerInput[] | null | undefined,
  metadata: { mockupWidth?: number | null; mockupHeight?: number | null } | null | undefined,
  artworkUrls: string[] | null | undefined
): DesignPlacements | null {
  const mockupWidth = Number(metadata?.mockupWidth);
  const mockupHeight = Number(metadata?.mockupHeight);
  if (!(mockupWidth > 0) || !(mockupHeight > 0)) return null;

  const placements: DesignPlacement[] = [];
  let imageIndex = 0;
  for (const layer of layers ?? []) {
    if (layer.type !== 'image' || layer.data?.type !== 'image' || !layer.data.src) continue;
    // 图案地址按「图片图层的顺序」对应，隐藏的图层也占一个位置。
    const src = artworkUrls?.[imageIndex++];
    if (layer.visible === false || !src) continue;
    const t = layer.transform ?? {};
    const width = (t.width ?? 0) * (t.scaleX ?? 1);
    const height = (t.height ?? 0) * (t.scaleY ?? 1);
    if (!(width > 0) || !(height > 0)) continue;
    placements.push({
      src, x: t.x ?? 0, y: t.y ?? 0, width, height,
      rotation: t.rotation ?? 0, opacity: layer.opacity ?? 1,
      flipX: t.flipX === true, flipY: t.flipY === true,
    });
  }
  return placements.length > 0 ? { mockupWidth, mockupHeight, layers: placements } : null;
}

/** 旋转后的外接矩形相对旋转原点（左上角）的偏移和尺寸。 */
export function rotatedBounds(width: number, height: number, degrees: number): { offsetX: number; offsetY: number; width: number; height: number } {
  const rad = (degrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const xs = [0, width * cos, -height * sin, width * cos - height * sin];
  const ys = [0, width * sin, height * cos, width * sin + height * cos];
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  // + 0 把 -0 归一成 0
  return { offsetX: minX + 0, offsetY: minY + 0, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY };
}

/**
 * 把一个矩形裁到画布范围内：返回它在画布上的位置，以及要从原图里取的区域（都取整）。
 * 完全在画布外时返回 null。
 */
export function clipToCanvas(
  left: number, top: number, width: number, height: number, canvasWidth: number, canvasHeight: number
): { left: number; top: number; cropLeft: number; cropTop: number; width: number; height: number } | null {
  const l = Math.round(left);
  const t = Math.round(top);
  const w = Math.round(width);
  const h = Math.round(height);
  const visibleLeft = Math.max(0, l);
  const visibleTop = Math.max(0, t);
  const visibleRight = Math.min(canvasWidth, l + w);
  const visibleBottom = Math.min(canvasHeight, t + h);
  if (visibleRight <= visibleLeft || visibleBottom <= visibleTop) return null;
  return {
    left: visibleLeft, top: visibleTop, cropLeft: visibleLeft - l, cropTop: visibleTop - t,
    width: visibleRight - visibleLeft, height: visibleBottom - visibleTop,
  };
}
