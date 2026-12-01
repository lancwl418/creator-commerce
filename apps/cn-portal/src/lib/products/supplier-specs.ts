import type { PrintAreaRow, SupplierProductSpecs, SupplierSpecsView } from '../types/supplier-specs';

/**
 * 把供应商规格整理成详情页展示用的结构。
 * 同一个印位在多种工艺下尺寸相同（常见）时合并成一行，工艺列出在一起；尺寸不同则各占一行。
 */
export function buildSupplierSpecsView(specs: SupplierProductSpecs): SupplierSpecsView {
  const printAreas: PrintAreaRow[] = [];
  for (const craft of specs.crafts) {
    for (const pos of craft.positions) {
      const position = [pos.groupCn || pos.group, pos.nameCn || pos.name].filter(Boolean).join(' · ');
      const existing = printAreas.find(
        (row) => row.position === position && row.widthCm === pos.widthCm && row.heightCm === pos.heightCm
      );
      if (existing) {
        if (!existing.crafts.includes(craft.name)) existing.crafts.push(craft.name);
      } else {
        printAreas.push({ position, widthCm: pos.widthCm, heightCm: pos.heightCm, crafts: [craft.name] });
      }
    }
  }

  return {
    season: specs.season,
    crafts: specs.crafts.map((craft) => craft.name),
    printAreas,
    sizeSpecs: specs.sizeSpecs,
    colors: specs.colors,
  };
}

/** 厘米 → 英寸，保留一位小数（可印区域在美国市场习惯按英寸看）。 */
export function cmToInches(cm: number): number {
  return Math.round((cm / 2.54) * 10) / 10;
}
