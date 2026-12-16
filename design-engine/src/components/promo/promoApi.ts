'use client';

import type {
  PromoBaseType,
  PromoProduct,
  PromoSessionInfo,
  PromoVersion,
  PromoVersionSummary,
} from '@/lib/promo/types';

/**
 * Thin client for /api/promo/*, carrying the rep's token on every call.
 *
 * The token is read through `getToken` on each request, so the host can hand
 * the editor a fresh token (PROMO_HOST_SET_TOKEN) without reloading it.
 * `onUnauthorized` fires on any 401, e.g. when the token has expired.
 */
export function createPromoApi(getToken: () => string, onUnauthorized?: (reason: string) => void) {
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(path, {
      ...init,
      headers: { Authorization: `Bearer ${getToken()}`, ...(init.headers as Record<string, string> | undefined) },
      cache: 'no-store',
    });
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    if (res.status === 401) onUnauthorized?.(body.error || 'unauthorized');
    if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
    return body as T;
  }

  const json = (data: unknown): RequestInit => ({
    body: JSON.stringify(data),
    headers: { 'Content-Type': 'application/json' },
  });

  return {
    session: () => call<PromoSessionInfo>('/api/promo/session'),

    product: (id: string) =>
      call<{ product: PromoProduct }>(`/api/promo/products/${encodeURIComponent(id)}`).then((r) => r.product),

    uploadBase: (file: File) => {
      const form = new FormData();
      form.append('file', file);
      return call<{ url: string }>('/api/promo/uploads', { method: 'POST', body: form }).then((r) => r.url);
    },

    listVersions: (query: { baseType: PromoBaseType; productId?: string | null; q?: string }) => {
      const params = new URLSearchParams({ base: query.baseType });
      if (query.productId) params.set('product_id', query.productId);
      if (query.q) params.set('q', query.q);
      return call<{ versions: PromoVersionSummary[] }>(`/api/promo/versions?${params}`).then((r) => r.versions);
    },

    getVersion: (id: string) =>
      call<{ version: PromoVersion }>(`/api/promo/versions/${encodeURIComponent(id)}`).then((r) => r.version),

    createVersion: (input: {
      name: string;
      baseType: PromoBaseType;
      productId?: string | null;
      baseImageUrl?: string | null;
      baseWidth?: number | null;
      baseHeight?: number | null;
      design: unknown;
      thumbnail: string;
    }) =>
      call<{ version: PromoVersion }>('/api/promo/versions', { method: 'POST', ...json(input) }).then(
        (r) => r.version,
      ),

    renameVersion: (id: string, name: string) =>
      call<{ ok: true }>(`/api/promo/versions/${encodeURIComponent(id)}`, { method: 'PATCH', ...json({ name }) }),

    deleteVersion: (id: string) =>
      call<{ ok: true }>(`/api/promo/versions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  };
}

export type PromoApi = ReturnType<typeof createPromoApi>;
