'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Download, FilePlus2, ImageUp, Package, Save } from 'lucide-react';
import EditorShell from '@/components/editor/EditorShell';
import Toolbar from '@/components/editor/Toolbar';
import DesignUploader from '@/components/editor/DesignUploader';
import LayerPanel from '@/components/editor/LayerPanel';
import PropertiesPanel from '@/components/editor/PropertiesPanel';
import { useDesignStore } from '@/stores/designStore';
import { useProductStore } from '@/stores/productStore';
import { useEditorStore } from '@/stores/editorStore';
import type { DesignDocument, DesignLayer } from '@/types/design';
import type { ProductTemplate } from '@/types/product';
import type { PromoProduct, PromoSessionInfo, PromoVersionSummary } from '@/lib/promo/types';
import {
  PROMO_VIEW_ID,
  adaptSavedDesign,
  buildBaseTemplate,
  canvasSafeUrl,
  measureImage,
} from '@/lib/promo/template';
import { createPromoApi } from './promoApi';
import PromoVersionsPanel from './PromoVersionsPanel';
import PromoSaveDialog from './PromoSaveDialog';

/**
 * Promo design editor: a sales rep opens a product (its main image is the
 * base), places artwork on it, downloads the mockup and saves named
 * versions they can find again later. They can also design on an image of
 * their own ("Upload own product image"); those versions stay in their own
 * history and never touch product management.
 *
 * Reuses the POD editor's canvas and panels; the POD page itself is untouched.
 */

type Mode = 'product' | 'custom' | 'none';

interface CustomBase {
  /** Stored URL (R2, or a data: URL in local demo without R2). */
  url: string;
  width: number;
  height: number;
}

interface Props {
  token: string;
  productId: string | null;
  parentOrigin: string | null;
}

/**
 * Messages the host page may send in (only accepted from parentOrigin):
 *   { type: 'PROMO_HOST_SET_TOKEN', token }  hand over a fresh sales token,
 *                                           e.g. after PROMO_EDITOR_AUTH_EXPIRED
 */
interface HostSetTokenMessage {
  type: 'PROMO_HOST_SET_TOKEN';
  token: string;
}

/** The unverified `sub` claim of a JWT, for comparing two tokens client-side. */
function tokenSubject(token: string): string | null {
  try {
    const payload = token.split('.')[1] ?? '';
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return json?.sub == null ? null : String(json.sub);
  } catch {
    return null;
  }
}

/** Post an event to the host page, only when it told us its origin. */
function notifyHost(parentOrigin: string | null, message: Record<string, unknown>) {
  if (!parentOrigin || typeof window === 'undefined' || window.parent === window) return;
  window.parent.postMessage(message, parentOrigin);
}

function captureComposite(maxSize: number, format: 'png' | 'jpeg'): Promise<string> {
  return new Promise((resolve) => {
    let done = false;
    window.dispatchEvent(
      new CustomEvent('ideamizer:capture-composite', {
        detail: {
          maxSize,
          format,
          callback: (url: string) => {
            done = true;
            resolve(url);
          },
        },
      }),
    );
    // Canvas not mounted: nothing answers.
    setTimeout(() => !done && resolve(''), 500);
  });
}

function fileSafe(name: string): string {
  return name.replace(/[^\w\- .]+/g, '_').trim().slice(0, 80) || 'design';
}

export default function PromoEditorApp({ token, productId, parentOrigin }: Props) {
  // The token can be replaced by the host mid-session, so the API reads it
  // through a ref and stays the same object (no reload of the canvas).
  const tokenRef = useRef(token);
  const authNotifiedRef = useRef(false);
  const api = useMemo(
    () =>
      createPromoApi(
        () => tokenRef.current,
        (reason) => {
          if (authNotifiedRef.current) return;
          authNotifiedRef.current = true;
          notifyHost(parentOrigin, { type: 'PROMO_EDITOR_AUTH_EXPIRED', reason });
        },
      ),
    [parentOrigin],
  );

  useEffect(() => {
    if (!parentOrigin) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== parentOrigin || e.source !== window.parent) return;
      const msg = e.data as Partial<HostSetTokenMessage> | null;
      if (msg?.type === 'PROMO_HOST_SET_TOKEN' && typeof msg.token === 'string' && msg.token) {
        // Only a refresh for the same rep: a different person means the host
        // should open a new iframe, not swap identities under open work.
        // (The server still verifies the signature on every call.)
        if (tokenSubject(msg.token) !== tokenSubject(tokenRef.current)) return;
        tokenRef.current = msg.token;
        authNotifiedRef.current = false;
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [parentOrigin]);

  const [session, setSession] = useState<PromoSessionInfo | null>(null);
  const [mode, setMode] = useState<Mode>('none');
  const [product, setProduct] = useState<PromoProduct | null>(null);
  const [productTemplate, setProductTemplate] = useState<ProductTemplate | null>(null);
  const [productError, setProductError] = useState<string | null>(null);
  const [customBase, setCustomBase] = useState<CustomBase | null>(null);
  const [current, setCurrent] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [suggestedVersion, setSuggestedVersion] = useState(1);
  const [listKey, setListKey] = useState(0);
  const [loading, setLoading] = useState(Boolean(productId));
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const template = useProductStore((s) => s.selectedTemplate);

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((n) => (n === msg ? null : n)), 3500);
  }, []);

  /** Show a template on the canvas with either a saved design or a blank one. */
  const showOnCanvas = useCallback((tpl: ProductTemplate, doc: DesignDocument | null) => {
    if (doc) {
      useDesignStore.getState().loadDesign(doc);
    } else {
      useDesignStore.getState().initDesign(tpl.id, [PROMO_VIEW_ID]);
    }
    useEditorStore.getState().setSelectedLayerIds([]);
    const products = useProductStore.getState();
    products.setEmbeddedTemplate(tpl);
    products.selectTemplate(tpl.id); // forces the canvas to redraw the loaded design
    setTimeout(() => useDesignStore.temporal.getState().clear(), 0);
  }, []);

  // ── Start: session + product ──
  useEffect(() => {
    useProductStore.getState().reset();
    api.session().then(setSession).catch((err) => setProductError(err.message));

    if (!productId) {
      setLoading(false);
      notifyHost(parentOrigin, { type: 'PROMO_EDITOR_READY', productId: null });
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const p = await api.product(productId);
        const size = await measureImage(p.imageUrl);
        if (cancelled) return;
        const tpl = buildBaseTemplate({ id: `promo-${p.source}-${p.id}`, name: p.name, imageUrl: p.imageUrl, ...size });
        setProduct(p);
        setProductTemplate(tpl);
        setMode('product');
        showOnCanvas(tpl, null);
        notifyHost(parentOrigin, { type: 'PROMO_EDITOR_READY', productId: p.id });
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'Could not load product';
          setProductError(message);
          notifyHost(parentOrigin, { type: 'PROMO_EDITOR_ERROR', code: 'product_load_failed', productId, message });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [api, productId, parentOrigin, showOnCanvas]);

  // ── Base switching ──
  const backToProduct = useCallback(() => {
    if (!productTemplate) return;
    setMode('product');
    setCustomBase(null);
    setCurrent(null);
    showOnCanvas(productTemplate, null);
  }, [productTemplate, showOnCanvas]);

  const handleOwnImage = useCallback(
    async (file: File) => {
      setBusy('Uploading image…');
      try {
        const url = await api.uploadBase(file);
        const display = canvasSafeUrl(url);
        const size = await measureImage(display);
        const tpl = buildBaseTemplate({ id: `promo-custom-${Date.now()}`, name: file.name, imageUrl: display, ...size });
        setCustomBase({ url, ...size });
        setMode('custom');
        setCurrent(null);
        showOnCanvas(tpl, null);
      } catch (err) {
        flash(err instanceof Error ? err.message : 'Upload failed');
      } finally {
        setBusy(null);
      }
    },
    [api, flash, showOnCanvas],
  );

  const newDesign = useCallback(() => {
    if (!template) return;
    setCurrent(null);
    showOnCanvas(template, null);
  }, [template, showOnCanvas]);

  // ── Versions ──
  const openVersion = useCallback(
    async (summary: PromoVersionSummary) => {
      setBusy('Opening…');
      try {
        const v = await api.getVersion(summary.id);
        let tpl: ProductTemplate | null = null;
        if (v.baseType === 'custom' && v.baseImageUrl) {
          const display = canvasSafeUrl(v.baseImageUrl);
          const size =
            v.baseWidth && v.baseHeight ? { width: v.baseWidth, height: v.baseHeight } : await measureImage(display);
          tpl = buildBaseTemplate({ id: `promo-custom-${v.id}`, name: v.name, imageUrl: display, ...size });
          setCustomBase({ url: v.baseImageUrl, ...size });
          setMode('custom');
        } else if (productTemplate) {
          tpl = productTemplate;
          setCustomBase(null);
          setMode('product');
        }
        if (!tpl) throw new Error('This version needs its product to be open');
        showOnCanvas(tpl, adaptSavedDesign(v.design, tpl));
        setCurrent({ id: v.id, name: v.name });
      } catch (err) {
        flash(err instanceof Error ? err.message : 'Could not open version');
      } finally {
        setBusy(null);
      }
    },
    [api, productTemplate, showOnCanvas, flash],
  );

  const openSaveDialog = useCallback(async () => {
    if (mode === 'none') return;
    try {
      const all = await api.listVersions({ baseType: mode, productId: product?.id });
      setSuggestedVersion(all.length + 1);
    } catch {
      setSuggestedVersion(1);
    }
    setSaveOpen(true);
  }, [api, mode, product]);

  const saveVersion = useCallback(
    async (name: string) => {
      if (mode === 'none') return;
      setBusy('Saving…');
      try {
        const thumbnail = await captureComposite(480, 'jpeg');
        const design = useDesignStore.getState().design;
        const v = await api.createVersion({
          name,
          baseType: mode,
          productId: mode === 'product' ? product?.id : null,
          baseImageUrl: mode === 'custom' ? customBase?.url : null,
          baseWidth: customBase?.width ?? null,
          baseHeight: customBase?.height ?? null,
          design: { ...design, name },
          thumbnail,
        });
        setCurrent({ id: v.id, name: v.name });
        setSaveOpen(false);
        setListKey((k) => k + 1);
        flash(`Saved "${v.name}"`);
        notifyHost(parentOrigin, {
          type: 'PROMO_EDITOR_VERSION_SAVED',
          versionId: v.id,
          name: v.name,
          baseType: v.baseType,
          productId: v.productId,
          thumbnailUrl: v.thumbnailUrl,
        });
      } catch (err) {
        flash(err instanceof Error ? err.message : 'Save failed');
      } finally {
        setBusy(null);
      }
    },
    [api, mode, product, customBase, parentOrigin, flash],
  );

  const download = useCallback(async () => {
    const dataUrl = await captureComposite(2000, 'png');
    if (!dataUrl) {
      flash('Could not render the image for download');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${fileSafe(current?.name || product?.name || 'design')}.png`;
    a.click();
  }, [current, product, flash]);

  // ── Canvas event plumbing (same events the POD editor uses) ──
  const onLayerAdded = useCallback((layer: DesignLayer) => {
    window.dispatchEvent(new CustomEvent('ideamizer:layer-added', { detail: layer }));
  }, []);
  const onReorderLayers = useCallback((orderedIds: string[]) => {
    window.dispatchEvent(new CustomEvent('ideamizer:layers-reordered', { detail: orderedIds }));
  }, []);

  const baseLabel =
    mode === 'product' && product
      ? `${product.name}${product.code ? ` · ${product.code}` : ''}`
      : mode === 'custom'
        ? 'Your own product image'
        : 'No product open';

  const onUploadInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleOwnImage(file);
    e.target.value = '';
  };

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-gray-50">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 py-2.5 bg-white border-b border-gray-200">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-gray-900 truncate">{baseLabel}</div>
          <div className="text-xs text-gray-500 truncate">
            {current ? `Editing: ${current.name}` : 'New design'}
            {session && ` · ${session.salesName || session.salesId}`}
            {session?.storage === 'memory' && (
              <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                Demo storage: cleared on restart
              </span>
            )}
          </div>
        </div>

        {mode === 'custom' && productTemplate && (
          <HeaderButton icon={<Package className="w-4 h-4" />} label="Back to product" onClick={backToProduct} />
        )}
        <HeaderButton
          icon={<ImageUp className="w-4 h-4" />}
          label="Upload own product image"
          onClick={() => uploadInputRef.current?.click()}
        />
        <input
          ref={uploadInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={onUploadInput}
        />
        {mode !== 'none' && (
          <>
            <HeaderButton icon={<FilePlus2 className="w-4 h-4" />} label="New" onClick={newDesign} />
            <HeaderButton icon={<Download className="w-4 h-4" />} label="Download" onClick={download} />
            <button
              onClick={openSaveDialog}
              disabled={Boolean(busy)}
              className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> Save version
            </button>
          </>
        )}
      </header>

      {mode !== 'none' && (
        <div className="hidden md:block">
          <Toolbar hideFileActions />
        </div>
      )}

      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left: artwork + layers */}
        {mode !== 'none' && (
          <aside className="hidden md:flex w-60 flex-col border-r border-gray-200 bg-white overflow-y-auto">
            <div className="p-3 border-b border-gray-200">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Add artwork</div>
              <DesignUploader onLayerAdded={onLayerAdded} />
            </div>
            <LayerPanel onReorderLayers={onReorderLayers} onDuplicateLayer={onLayerAdded} />
          </aside>
        )}

        {/* Center */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {loading ? (
            <CenterMessage text="Loading product…" />
          ) : mode === 'none' ? (
            <EmptyBase error={productError} onFile={handleOwnImage} />
          ) : (
            <EditorShell />
          )}
        </main>

        {/* Right: versions + properties */}
        <aside className="hidden md:flex w-72 flex-col border-l border-gray-200 bg-white overflow-hidden">
          <PromoVersionsPanel
            api={api}
            activeBase={mode === 'product' ? 'product' : 'custom'}
            productId={product?.id ?? null}
            currentId={current?.id ?? null}
            refreshKey={listKey}
            onOpen={openVersion}
            onRenamed={(id, name) => {
              if (current?.id === id) setCurrent({ id, name });
            }}
            onDeleted={(id) => {
              if (current?.id === id) setCurrent(null);
            }}
            onError={flash}
          />
          {mode !== 'none' && (
            <div className="border-t border-gray-200 max-h-[45%] overflow-y-auto">
              <PropertiesPanel onReorderLayers={onReorderLayers} />
            </div>
          )}
        </aside>
      </div>

      {saveOpen && (
        <PromoSaveDialog
          suggestedVersion={suggestedVersion}
          initialName={current?.name}
          saving={busy === 'Saving…'}
          onCancel={() => setSaveOpen(false)}
          onSave={saveVersion}
        />
      )}

      {busy && busy !== 'Saving…' && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/20">
          <div className="rounded-lg bg-white px-5 py-3 text-sm text-gray-700 shadow-lg">{busy}</div>
        </div>
      )}
      {notice && (
        <div className="fixed bottom-5 left-1/2 z-[160] -translate-x-1/2 rounded-lg bg-gray-900 px-4 py-2 text-sm text-white shadow-lg">
          {notice}
        </div>
      )}
    </div>
  );
}

function HeaderButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
    >
      {icon}
      <span className="hidden lg:inline">{label}</span>
    </button>
  );
}

function CenterMessage({ text }: { text: string }) {
  return <div className="flex-1 flex items-center justify-center text-sm text-gray-500">{text}</div>;
}

function EmptyBase({ error, onFile }: { error: string | null; onFile: (file: File) => void }) {
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    multiple: false,
    accept: { 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/webp': ['.webp'] },
    onDrop: (files) => files[0] && onFile(files[0]),
  });
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8">
      {error && <div className="max-w-md text-center text-sm text-red-600">{error}</div>}
      <div
        {...getRootProps()}
        className={`w-full max-w-md cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
          isDragActive ? 'border-blue-500 bg-blue-50' : 'border-gray-300 bg-white hover:border-gray-400'
        }`}
      >
        <input {...getInputProps()} />
        <ImageUp className="mx-auto mb-3 h-8 w-8 text-gray-400" />
        <div className="text-sm font-medium text-gray-700">Upload own product image</div>
        <div className="mt-1 text-xs text-gray-500">
          PNG, JPG or WebP. Designs on it are saved to your own history only.
        </div>
      </div>
      <div className="text-xs text-gray-400">Or open one of your saved designs on the right.</div>
    </div>
  );
}
