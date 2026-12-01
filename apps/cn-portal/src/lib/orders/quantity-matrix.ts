import type { BlankVariant } from '../types/product';

type OptionKey = 'option1' | 'option2' | 'option3';

/** 颜色 / 尺码分别存在 variant 的哪个 option 字段（来自 resolveOptionDimensions） */
export interface MatrixOptionKeys {
  color?: OptionKey;
  size?: OptionKey;
}

export interface QuantityMatrixRow {
  /** 颜色名；产品没有颜色维度时为 null（只有一行） */
  color: string | null;
  /** 该颜色的图（ERP 原始路径） */
  image: string | null;
  /** 与 sizes 一一对应；该颜色没有这个尺码时为 null */
  cells: (BlankVariant | null)[];
}

export interface QuantityMatrix {
  sizes: string[];
  rows: QuantityMatrixRow[];
}

/**
 * 把可下单的 variant 排成「颜色一行 × 尺码一列」的数量表。
 * 行、列都按 variant 出现的顺序（即 ERP 的 SKU 顺序）。
 * 排不成表时返回 null（调用方退回逐行列表）：没有尺码维度、有 variant 缺尺码，
 * 或同一「颜色 + 尺码」对应多个 variant（还有第三个维度）。
 */
export function buildQuantityMatrix(variants: BlankVariant[], keys: MatrixOptionKeys): QuantityMatrix | null {
  if (!keys.size || variants.length === 0) return null;
  const sizes: string[] = [];
  const rows = new Map<string, QuantityMatrixRow>();
  const placed = new Map<string, Map<string, BlankVariant>>();

  for (const variant of variants) {
    const size = variant[keys.size];
    if (!size) return null;
    const color = keys.color ? variant[keys.color] : null;
    if (keys.color && !color) return null;
    const rowKey = color ?? '';

    if (!sizes.includes(size)) sizes.push(size);
    if (!rows.has(rowKey)) {
      rows.set(rowKey, { color, image: null, cells: [] });
      placed.set(rowKey, new Map());
    }
    const row = rows.get(rowKey)!;
    const bySize = placed.get(rowKey)!;
    if (bySize.has(size)) return null;
    bySize.set(size, variant);
    if (!row.image && variant.skuImage) row.image = variant.skuImage;
  }

  for (const [rowKey, row] of rows) {
    row.cells = sizes.map((size) => placed.get(rowKey)!.get(size) ?? null);
  }
  return { sizes, rows: [...rows.values()] };
}
