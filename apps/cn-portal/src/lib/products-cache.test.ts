import { describe, expect, it } from 'vitest';
import type { ErpProduct } from '@creator-commerce/shared/erp/types';
import { cacheProductsForEditor, sanitizeProductForEditor, takeCachedProducts } from './products-cache';

const product = {
  id: 'p1', suppliers: [{ id: 's' }], pricingGroups: [{ name: 'VIP' }],
  prodSkuList: [{ id: '1', sku: 'a', costPrice: 3, compareAtPrice: 9, price: 5 }],
} as unknown as ErpProduct;

describe('编辑器产品缓存', () => {
  it('下发前去掉供应商报价、定价分组和 SKU 成本', () => {
    expect(sanitizeProductForEditor(product)).toEqual({ id: 'p1', prodSkuList: [{ id: '1', sku: 'a', price: 5 }] });
  });

  it('第一次读取起 30 秒内可重复读，之后失效', async () => {
    const key = cacheProductsForEditor([product], 0);
    expect(await takeCachedProducts(key, 1_000)).toHaveLength(1);
    expect(await takeCachedProducts(key, 20_000)).toHaveLength(1);
    expect(await takeCachedProducts(key, 31_001)).toBeNull();
  });

  it('一直没人读的 key 5 分钟后失效；不存在的 key 读不到', async () => {
    const key = cacheProductsForEditor([product], 0);
    expect(await takeCachedProducts(key, 5 * 60 * 1000)).toBeNull();
    expect(await takeCachedProducts('missing', 0)).toBeNull();
  });
});
