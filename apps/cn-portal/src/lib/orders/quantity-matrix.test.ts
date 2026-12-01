import { describe, expect, it } from 'vitest';
import type { BlankVariant } from '../types/product';
import { buildQuantityMatrix } from './quantity-matrix';

function variant(color: string | null, size: string | null, extra: Partial<BlankVariant> = {}): BlankVariant {
  return { skuId: `${color}-${size}`, sku: `S-${color}-${size}`, option1: color, option2: size, option3: null, skuImage: null, cost: 5, ...extra };
}
const keys = { color: 'option1', size: 'option2' } as const;

describe('数量表（颜色 × 尺码）', () => {
  it('颜色一行、尺码一列，顺序跟 variant 出现的顺序', () => {
    const matrix = buildQuantityMatrix(
      [variant('White', 'S'), variant('White', 'M'), variant('Black', 'S'), variant('Black', 'M')], keys
    )!;
    expect(matrix.sizes).toEqual(['S', 'M']);
    expect(matrix.rows.map((row) => [row.color, row.cells.map((cell) => cell?.skuId)])).toEqual([
      ['White', ['White-S', 'White-M']],
      ['Black', ['Black-S', 'Black-M']],
    ]);
  });

  it('某颜色缺某尺码时该格为空', () => {
    const matrix = buildQuantityMatrix([variant('White', 'S'), variant('White', 'XL'), variant('Black', 'XL')], keys)!;
    expect(matrix.sizes).toEqual(['S', 'XL']);
    expect(matrix.rows[1].cells.map((cell) => cell?.skuId ?? null)).toEqual([null, 'Black-XL']);
  });

  it('行图取该颜色第一张有图的 SKU 图', () => {
    const matrix = buildQuantityMatrix(
      [variant('White', 'S'), variant('White', 'M', { skuImage: 'white.png' })], keys
    )!;
    expect(matrix.rows[0].image).toBe('white.png');
  });

  it('没有颜色维度时只有一行', () => {
    const matrix = buildQuantityMatrix([variant(null, 'S'), variant(null, 'M')], { size: 'option2' })!;
    expect(matrix.rows).toHaveLength(1);
    expect(matrix.rows[0].color).toBeNull();
  });

  it('排不成表时返回 null：没有尺码维度、缺尺码、同一格多个 variant', () => {
    expect(buildQuantityMatrix([variant('White', 'S')], { color: 'option1' })).toBeNull();
    expect(buildQuantityMatrix([variant('White', null)], keys)).toBeNull();
    expect(buildQuantityMatrix([variant('White', 'S'), variant('White', 'S', { skuId: 'dup' })], keys)).toBeNull();
    expect(buildQuantityMatrix([], keys)).toBeNull();
  });
});
