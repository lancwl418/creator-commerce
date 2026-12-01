import crypto from 'node:crypto';
import sharp from 'sharp';
import { r2ObjectExists, r2PublicUrl, uploadToR2AtKey } from '@creator-commerce/shared/storage/r2';
import { ensureErpThumbnailUrl } from '../erp-thumb.server';
import { clipToCanvas, rotatedBounds, type DesignPlacements } from './design-placement';

/** 底图用的缩略图宽度（与产品页主图的 w=900 是同一份 R2 缓存） */
const BASE_THUMB_WIDTH = 900;

async function fetchBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * 把图案合成到某个颜色的产品图上，存 R2，返回效果图地址。
 *
 * 快的原因：底图用 R2 里缓存的缩略图（不回 ERP 下载几 MB 的原图），图案也在 R2；
 * 只给实际要用的颜色合成；key 由「产品 + 底图 + 摆放」决定，合成过的直接复用。
 * 摆放规则与页面叠图一致（见 design-placement.ts）。
 */
export async function ensureDesignPreview(
  productInstanceId: string, baseImagePath: string, placements: DesignPlacements
): Promise<string> {
  const { mockupWidth, mockupHeight, layers } = placements;
  const hash = crypto.createHash('sha256').update(JSON.stringify([baseImagePath, placements])).digest('hex').slice(0, 24);
  const key = `design-previews/${productInstanceId}/${hash}.jpg`;
  if (await r2ObjectExists(key)) return r2PublicUrl(key);

  const baseUrl = await ensureErpThumbnailUrl(baseImagePath, BASE_THUMB_WIDTH);
  if (!baseUrl) throw new Error(`No base image for ${baseImagePath}`);
  // 与设计器一致：底图铺满 mockup 画布（cover）；透明底的产品图垫白底。
  const base = await sharp(await fetchBuffer(baseUrl))
    .resize(mockupWidth, mockupHeight, { fit: 'cover' })
    .flatten({ background: '#ffffff' })
    .png()
    .toBuffer();

  const overlays: sharp.OverlayOptions[] = [];
  for (const layer of layers) {
    let image = sharp(await fetchBuffer(layer.src))
      .resize(Math.max(1, Math.round(layer.width)), Math.max(1, Math.round(layer.height)), { fit: 'fill' })
      .ensureAlpha();
    if (layer.flipX) image = image.flop();
    if (layer.flipY) image = image.flip();
    let buffer = await image.png().toBuffer();
    let left = layer.x;
    let top = layer.y;
    let width = Math.round(layer.width);
    let height = Math.round(layer.height);
    if (layer.rotation % 360 !== 0) {
      // sharp 旋转后输出外接矩形；按「绕左上角旋转」算出它在画布上的位置。
      const bounds = rotatedBounds(layer.width, layer.height, layer.rotation);
      buffer = await sharp(buffer).rotate(layer.rotation, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
      const meta = await sharp(buffer).metadata();
      left += bounds.offsetX;
      top += bounds.offsetY;
      width = meta.width ?? Math.round(bounds.width);
      height = meta.height ?? Math.round(bounds.height);
    }
    if (layer.opacity < 1) {
      buffer = await sharp(buffer).ensureAlpha().linear([1, 1, 1, layer.opacity], [0, 0, 0, 0]).png().toBuffer();
    }
    // sharp 不接受超出底图的叠加图：先裁到画布范围内。
    const clip = clipToCanvas(left, top, width, height, mockupWidth, mockupHeight);
    if (!clip) continue;
    const visible = await sharp(buffer)
      .extract({ left: clip.cropLeft, top: clip.cropTop, width: clip.width, height: clip.height })
      .png()
      .toBuffer();
    overlays.push({ input: visible, left: clip.left, top: clip.top });
  }

  const jpeg = await sharp(base).composite(overlays).jpeg({ quality: 85 }).toBuffer();
  return uploadToR2AtKey(new Uint8Array(jpeg), key, 'image/jpeg');
}
