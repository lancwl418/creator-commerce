'use client';

import { useEffect, useState } from 'react';
import { Check, Pencil, Search, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { PromoBaseType, PromoVersionSummary } from '@/lib/promo/types';
import type { PromoApi } from './promoApi';

interface Props {
  api: PromoApi;
  /** Which list matches what is on the canvas right now. */
  activeBase: PromoBaseType;
  /** The product opened by the host, if any. */
  productId: string | null;
  currentId: string | null;
  /** Bump to reload after a save. */
  refreshKey: number;
  onOpen: (v: PromoVersionSummary) => void;
  onRenamed: (id: string, name: string) => void;
  onDeleted: (id: string) => void;
  onError: (message: string) => void;
}

/** The rep's own saved versions: this product's, or those on their own images. */
export default function PromoVersionsPanel({
  api, activeBase, productId, currentId, refreshKey, onOpen, onRenamed, onDeleted, onError,
}: Props) {
  const [tab, setTab] = useState<PromoBaseType>(productId ? activeBase : 'custom');
  const [followed, setFollowed] = useState(`${activeBase}|${productId ?? ''}`);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [versions, setVersions] = useState<PromoVersionSummary[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [reload, setReload] = useState(0);

  // Follow the canvas when it switches between product and own image.
  const followKey = `${activeBase}|${productId ?? ''}`;
  if (followed !== followKey) {
    setFollowed(followKey);
    setTab(productId ? activeBase : 'custom');
  }

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const requestKey = `${tab}|${productId ?? ''}|${query}|${refreshKey}|${reload}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    if (tab === 'product' && !productId) return;
    let cancelled = false;
    api
      .listVersions({ baseType: tab, productId: tab === 'product' ? productId : null, q: query || undefined })
      .then((list) => !cancelled && setVersions(list))
      .catch((err) => !cancelled && onError(err instanceof Error ? err.message : 'Could not load versions'))
      .finally(() => !cancelled && setLoadedKey(requestKey));
    return () => {
      cancelled = true;
    };
  }, [api, tab, productId, query, requestKey, onError]);

  const commitRename = async () => {
    if (!editing) return;
    const name = editing.name.trim();
    if (!name) return setEditing(null);
    try {
      await api.renameVersion(editing.id, name);
      onRenamed(editing.id, name);
      setEditing(null);
      setReload((r) => r + 1);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Rename failed');
    }
  };

  const remove = async (v: PromoVersionSummary) => {
    if (!window.confirm(`Delete "${v.name}"? This can't be undone.`)) return;
    try {
      await api.deleteVersion(v.id);
      onDeleted(v.id);
      setReload((r) => r + 1);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-gray-200 px-3 pt-3 pb-2">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">My saved designs</div>
        {productId && (
          <div className="mb-2 flex rounded-md bg-gray-100 p-0.5 text-xs">
            {(['product', 'custom'] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn(
                  'flex-1 rounded px-2 py-1 font-medium',
                  tab === t ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500',
                )}
              >
                {t === 'product' ? 'This product' : 'My own images'}
              </button>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2 rounded-md border border-gray-200 px-2 py-1.5">
          <Search className="h-3.5 w-3.5 text-gray-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search PO, customer, version"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {loading && versions.length === 0 ? (
          <div className="p-3 text-xs text-gray-400">Loading…</div>
        ) : versions.length === 0 ? (
          <div className="p-3 text-xs text-gray-400">
            {query ? 'No matching versions.' : 'Nothing saved here yet.'}
          </div>
        ) : (
          <ul className="space-y-1.5">
            {versions.map((v) => (
              <li
                key={v.id}
                className={cn(
                  'group flex items-center gap-2 rounded-md border p-1.5',
                  v.id === currentId ? 'border-blue-300 bg-blue-50/50' : 'border-transparent hover:bg-gray-50',
                )}
              >
                <button onClick={() => onOpen(v)} className="h-12 w-12 shrink-0 overflow-hidden rounded bg-gray-100">
                  {v.thumbnailUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={v.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  {editing?.id === v.id ? (
                    <div className="flex items-center gap-1">
                      <input
                        autoFocus
                        value={editing.name}
                        onChange={(e) => setEditing({ id: v.id, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename();
                          if (e.key === 'Escape') setEditing(null);
                        }}
                        className="w-full rounded border border-gray-300 px-1 py-0.5 text-sm"
                      />
                      <button onClick={commitRename} title="Save name" className="p-0.5">
                        <Check className="h-3.5 w-3.5 text-green-600" />
                      </button>
                      <button onClick={() => setEditing(null)} title="Cancel" className="p-0.5">
                        <X className="h-3.5 w-3.5 text-gray-500" />
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => onOpen(v)} className="block w-full text-left">
                      <div className="truncate text-sm font-medium text-gray-800">{v.name}</div>
                      <div className="text-[11px] text-gray-400">{new Date(v.createdAt).toLocaleString()}</div>
                    </button>
                  )}
                </div>
                {editing?.id !== v.id && (
                  <div className="flex shrink-0 opacity-0 group-hover:opacity-100">
                    <button onClick={() => setEditing({ id: v.id, name: v.name })} title="Rename" className="p-1">
                      <Pencil className="h-3.5 w-3.5 text-gray-500" />
                    </button>
                    <button onClick={() => remove(v)} title="Delete" className="p-1">
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
