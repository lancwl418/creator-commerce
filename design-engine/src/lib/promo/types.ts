/**
 * Types shared by the promo editor's client and its API routes.
 * Kept free of server-only imports so the browser bundle can use them.
 */

/** A product as the promo editor needs it: just enough to draw a base image. */
export interface PromoProduct {
  id: string;
  /** Which product source answered (e.g. "erp"); stored on each version. */
  source: string;
  name: string;
  /** Item / style number shown next to the name, if the source has one. */
  code: string | null;
  /** Same-origin URL of the main image, safe to draw on the canvas. */
  imageUrl: string;
}

export type PromoBaseType = 'product' | 'custom';

/** Version as listed in the history panel. */
export interface PromoVersionSummary {
  id: string;
  name: string;
  baseType: PromoBaseType;
  productSource: string | null;
  productId: string | null;
  thumbnailUrl: string | null;
  createdAt: string;
}

/** Full version, returned when a rep opens one. */
export interface PromoVersion extends PromoVersionSummary {
  /** Serialized DesignDocument. */
  design: unknown;
  /** Custom base only: the uploaded base image. */
  baseImageUrl: string | null;
  baseWidth: number | null;
  baseHeight: number | null;
}

export interface PromoSessionInfo {
  salesId: string;
  salesName: string | null;
  org: string;
  /** "supabase" or "memory" (demo storage, lost on restart). */
  storage: string;
}
