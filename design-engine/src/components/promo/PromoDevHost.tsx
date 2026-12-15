'use client';

import { useEffect, useState } from 'react';

/**
 * Stand-in for the promo site while there is no real sales data: choose a
 * made-up rep and a product, and the editor opens in an iframe exactly as the
 * host will open it. Switching reps shows that each one only sees their own
 * saved versions.
 */

const DEMO_REPS = [
  { id: 'demo-alice', name: 'Alice Chen' },
  { id: 'demo-bob', name: 'Bob Smith' },
  { id: 'demo-carol', name: 'Carol Wang' },
];

interface ProductOption {
  id: string;
  label: string;
}

export default function PromoDevHost() {
  const [rep, setRep] = useState(DEMO_REPS[0].id);
  const [productId, setProductId] = useState('');
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState<string[]>([]);

  // A few ERP products to pick from (same list the POD editor demo uses).
  useEffect(() => {
    fetch('/api/erp-products?pageNo=1&pageSize=50')
      .then((r) => r.json())
      .then((data) => {
        const records = (data?.result?.records ?? []) as Array<{
          id: string | number;
          itemEnName?: string;
          itemCnName?: string;
          itemNo?: string;
        }>;
        setProducts(
          records.map((p) => ({
            id: String(p.id),
            label: `${p.itemEnName || p.itemCnName || 'Product'}${p.itemNo ? ` (${p.itemNo})` : ''}`,
          })),
        );
      })
      .catch(() => setProducts([]));
  }, []);

  // Show what the editor reports back to its host.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const data = e.data as { type?: string } | null;
      if (data?.type?.startsWith('PROMO_EDITOR_')) {
        setEvents((list) => [`${new Date().toLocaleTimeString()} ${JSON.stringify(data)}`, ...list].slice(0, 8));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const open = async (withProduct: boolean) => {
    setError(null);
    const r = DEMO_REPS.find((x) => x.id === rep)!;
    try {
      const res = await fetch(`/api/promo/dev-token?sales=${encodeURIComponent(r.id)}&name=${encodeURIComponent(r.name)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not get a demo token');
      const params = new URLSearchParams({ token: body.token, parent_origin: window.location.origin });
      if (withProduct) {
        if (!productId.trim()) throw new Error('Pick or type a product ID first');
        params.set('product_id', productId.trim());
      }
      setSrc(`/embed/promo?${params}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    }
  };

  return (
    <div className="flex h-screen flex-col bg-gray-100">
      <div className="flex flex-wrap items-end gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <div>
          <div className="text-sm font-semibold text-gray-900">Promo design tool demo</div>
          <div className="text-xs text-gray-500">Stands in for the promo site. Sales reps here are made up.</div>
        </div>
        <label className="text-xs text-gray-600">
          Sales rep
          <select value={rep} onChange={(e) => setRep(e.target.value)} className="block rounded-md border border-gray-300 px-2 py-1.5 text-sm">
            {DEMO_REPS.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs text-gray-600">
          Product (ERP)
          {products.length > 0 ? (
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className="block max-w-xs rounded-md border border-gray-300 px-2 py-1.5 text-sm">
              <option value="">Choose a product…</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          ) : (
            <input value={productId} onChange={(e) => setProductId(e.target.value)} placeholder="ERP product ID" className="block rounded-md border border-gray-300 px-2 py-1.5 text-sm" />
          )}
        </label>
        <button onClick={() => open(true)} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700">
          Open product
        </button>
        <button onClick={() => open(false)} className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
          Open without product
        </button>
        {error && <div className="text-sm text-red-600">{error}</div>}
      </div>

      <div className="min-h-0 flex-1 p-3">
        {src ? (
          <iframe key={src} src={src} className="h-full w-full rounded-lg border border-gray-300 bg-white" title="Promo design tool" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-gray-500">
            Pick a rep and a product, then open the tool.
          </div>
        )}
      </div>

      {events.length > 0 && (
        <div className="max-h-28 overflow-y-auto border-t border-gray-200 bg-white px-4 py-2 font-mono text-[11px] text-gray-600">
          {events.map((e, i) => <div key={i}>{e}</div>)}
        </div>
      )}
    </div>
  );
}
