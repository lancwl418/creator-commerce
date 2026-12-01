import type { ErpProduct } from '@creator-commerce/shared/erp/types';

// 把要编辑的产品放进进程内缓存，Design Engine 通过 /api/erp/products-cache?key= 取走。
// 与 Creator Portal 的做法一致；这里在服务端写入，所以可以先把成本、报价等敏感字段去掉。

const CACHE_TTL_MS = 5 * 60 * 1000;
/** 第一次被读取后还能再读多久：编辑器 iframe 可能连着加载两次（开发模式必然如此），都要拿得到数据。 */
const READ_GRACE_MS = 30 * 1000;
const CACHE_ENTRIES = 200;

interface CacheEntry {
  products: unknown[];
  expiresAt: number;
  read: boolean;
}

// 设计页（写）和 /api/erp/products-cache（读）在 Next 里可能是两份模块实例（开发模式下必然如此），
// 模块级变量不共享，所以缓存挂在 globalThis 上，保证同一进程里只有一份。
const globalStore = globalThis as typeof globalThis & { __cnPortalEditorProducts?: Map<string, CacheEntry> };
const cache = (globalStore.__cnPortalEditorProducts ??= new Map<string, CacheEntry>());

function prune(now: number): void {
  for (const [key, entry] of cache) if (entry.expiresAt <= now) cache.delete(key);
  // Map 按插入顺序遍历，超量时先丢最早的。
  while (cache.size > CACHE_ENTRIES) cache.delete(cache.keys().next().value!);
}

/** Design Engine 只用产品主档、SKU 规格和图片；供应商报价、定价分组、SKU 成本不下发到浏览器。 */
export function sanitizeProductForEditor(product: ErpProduct): Record<string, unknown> {
  const { suppliers: _suppliers, pricingGroups: _pricingGroups, prodSkuList, ...rest } = product;
  return {
    ...rest,
    prodSkuList: (prodSkuList ?? []).map((sku) => {
      const { costPrice: _costPrice, compareAtPrice: _compareAtPrice, ...skuRest } = sku as typeof sku & { costPrice?: unknown; compareAtPrice?: unknown };
      return skuRest;
    }),
  };
}

export function cacheProductsForEditor(products: ErpProduct[], now = Date.now()): string {
  prune(now);
  const key = crypto.randomUUID();
  cache.set(key, { products: products.map(sanitizeProductForEditor), expiresAt: now + CACHE_TTL_MS, read: false });
  return key;
}

/** 读取后很快作废：第一次读取起 30 秒内可重复读，之后 key 失效。 */
export async function takeCachedProducts(key: string, now = Date.now()): Promise<unknown[] | null> {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt <= now) {
    cache.delete(key);
    return null;
  }
  if (!entry.read) {
    entry.read = true;
    entry.expiresAt = Math.min(entry.expiresAt, now + READ_GRACE_MS);
  }
  return entry.products;
}
