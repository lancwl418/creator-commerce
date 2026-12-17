import { r2Configured, uploadObject } from '@/lib/r2';
import type { PromoArtwork } from './types';

/**
 * Image handling for promo versions.
 *
 * Artwork that reps drop on the canvas lives in the design as data: URLs.
 * Before a version is stored, those are moved to R2 so the database row only
 * keeps links. Without R2 (local demo) the data: URLs are kept inline.
 */

const EXT_BY_TYPE: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

export const ALLOWED_IMAGE_TYPES = new Set(Object.keys(EXT_BY_TYPE));

const PROXY_PREFIX = '/api/image-proxy?url=';

export async function storeImageBytes(
  bytes: Uint8Array,
  contentType: string,
  folder: 'bases' | 'art' | 'thumbs',
): Promise<string> {
  const ext = EXT_BY_TYPE[contentType];
  if (!ext) throw new Error(`unsupported image type: ${contentType}`);
  if (!r2Configured()) {
    return `data:${contentType};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  const { url } = await uploadObject(bytes, contentType, `promo/${folder}`, ext);
  return url;
}

function decodeDataUrl(src: string): { bytes: Uint8Array; type: string } | null {
  const m = /^data:([^;,]+);base64,([\s\S]*)$/.exec(src);
  if (!m) return null;
  return { type: m[1], bytes: new Uint8Array(Buffer.from(m[2], 'base64')) };
}

/** Store a data: URL image (e.g. a thumbnail); passes through anything else. */
export async function persistDataUrl(
  src: string | null | undefined,
  folder: 'bases' | 'art' | 'thumbs',
): Promise<string | null> {
  if (!src) return null;
  if (!r2Configured()) return src;
  const decoded = decodeDataUrl(src);
  if (!decoded || !ALLOWED_IMAGE_TYPES.has(decoded.type)) return src.startsWith('data:') ? null : src;
  return storeImageBytes(decoded.bytes, decoded.type, folder);
}

/** Undo the client's same-origin proxy wrapping so we store the real URL. */
export function unwrapProxy(src: string): string {
  if (src.startsWith(PROXY_PREFIX)) {
    try {
      return decodeURIComponent(src.slice(PROXY_PREFIX.length));
    } catch {
      return src;
    }
  }
  return src;
}

/**
 * Walk a DesignDocument and replace inline image sources with stored URLs.
 * The document shape is owned by the editor, so this only touches
 * views[*].layers[*].data.src and leaves everything else as is.
 */
export async function persistDesignImages(design: unknown): Promise<unknown> {
  if (!design || typeof design !== 'object') return design;
  const doc = structuredClone(design) as { views?: Record<string, { layers?: unknown[] }> };
  const cache = new Map<string, string>();

  for (const view of Object.values(doc.views ?? {})) {
    for (const layer of view?.layers ?? []) {
      const data = (layer as { data?: { src?: unknown } }).data;
      if (!data || typeof data.src !== 'string') continue;
      const src = unwrapProxy(data.src);
      if (src.startsWith('data:')) {
        const known = cache.get(src);
        if (known) {
          data.src = known;
          continue;
        }
        const stored = (await persistDataUrl(src, 'art')) ?? src;
        cache.set(src, stored);
        data.src = stored;
      } else {
        data.src = src;
      }
    }
  }
  return doc;
}

/**
 * The original artwork files on a stored design: every image layer's source,
 * once each, bottom layer first. These are the files the rep uploaded (or the
 * result of an in-editor edit such as background removal), not the mockup.
 */
export function listArtworks(design: unknown): PromoArtwork[] {
  const doc = design as { views?: Record<string, { layers?: unknown[] }> } | null;
  const seen = new Set<string>();
  const out: PromoArtwork[] = [];
  for (const view of Object.values(doc?.views ?? {})) {
    for (const layer of view?.layers ?? []) {
      const l = layer as { type?: unknown; name?: unknown; data?: { src?: unknown; originalWidth?: unknown; originalHeight?: unknown } };
      if (l.type !== 'image' || typeof l.data?.src !== 'string') continue;
      const url = unwrapProxy(l.data.src);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
      out.push({
        url,
        name: typeof l.name === 'string' && l.name ? l.name : `artwork-${out.length + 1}`,
        width: num(l.data.originalWidth),
        height: num(l.data.originalHeight),
      });
    }
  }
  return out;
}
