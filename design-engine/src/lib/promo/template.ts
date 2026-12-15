import type { ProductTemplate } from '@/types/product';
import type { DesignDocument } from '@/types/design';

/**
 * Client-side helpers that turn "one base image" into an editor template.
 *
 * Promo designs are freeform mockups on a product photo, so the whole image
 * is the design area (no print-area clipping or DPI warnings). Every promo
 * template has a single view with the same id, which keeps saved versions
 * loadable even if the product's image changes later.
 */

export const PROMO_VIEW_ID = 'promo-front';
const MAX_SIDE = 1000;

export function measureImage(src: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Could not load image'));
    img.src = src;
  });
}

/** Same-origin URL for drawing on the canvas without tainting it. */
export function canvasSafeUrl(src: string): string {
  if (!src || src.startsWith('/') || src.startsWith('data:')) return src;
  return `/api/image-proxy?url=${encodeURIComponent(src)}`;
}

export function buildBaseTemplate(opts: {
  id: string;
  name: string;
  imageUrl: string;
  width: number;
  height: number;
}): ProductTemplate {
  const w = opts.width || MAX_SIDE;
  const h = opts.height || MAX_SIDE;
  const scale = MAX_SIDE / Math.max(w, h);
  const mockupWidth = Math.round(w * scale);
  const mockupHeight = Math.round(h * scale);

  return {
    id: opts.id,
    type: 'promo',
    name: opts.name,
    description: '',
    defaultViewId: PROMO_VIEW_ID,
    metadata: { source: 'promo' },
    views: [
      {
        id: PROMO_VIEW_ID,
        label: 'Front',
        mockupImageUrl: opts.imageUrl,
        mockupWidth,
        mockupHeight,
        printableArea: {
          shape: { type: 'rect' },
          x: 0,
          y: 0,
          width: mockupWidth,
          height: mockupHeight,
          physicalWidthInches: 10,
          physicalHeightInches: (10 * mockupHeight) / mockupWidth,
          minDPI: 0,
        },
      },
    ],
  };
}

/**
 * Fit a saved design onto the current template: point it at the template id,
 * put its layers on the promo view, and route remote images through the
 * same-origin proxy.
 */
export function adaptSavedDesign(saved: unknown, template: ProductTemplate): DesignDocument | null {
  if (!saved || typeof saved !== 'object') return null;
  const doc = structuredClone(saved) as DesignDocument;
  const views = doc.views ?? {};
  const source = views[PROMO_VIEW_ID] ?? Object.values(views)[0];
  const layers = (source?.layers ?? []).map((layer) => {
    const data = layer.data as { src?: unknown };
    if (layer.type === 'image' && typeof data?.src === 'string') {
      return { ...layer, data: { ...layer.data, src: canvasSafeUrl(data.src) } } as typeof layer;
    }
    return layer;
  });
  return {
    ...doc,
    productTemplateId: template.id,
    views: { [PROMO_VIEW_ID]: { ...(source ?? {}), viewId: PROMO_VIEW_ID, layers } },
  };
}
