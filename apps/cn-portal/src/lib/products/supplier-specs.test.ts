import { describe, expect, it } from 'vitest';
import { buildSupplierSpecsView, cmToInches } from './supplier-specs';
import type { SupplierProductSpecs } from '../types/supplier-specs';

const position = (overrides: Partial<SupplierProductSpecs['crafts'][number]['positions'][number]>) => ({
  printCode: '5', group: 'Front', groupCn: '正面', name: 'Regular', nameCn: '常规', widthCm: 38.1, heightCm: 48.26,
  ...overrides,
});

function specs(overrides: Partial<SupplierProductSpecs>): SupplierProductSpecs {
  return { erpProductId: 'p1', styleCode: 'DG505', season: null, crafts: [], sizeSpecs: [], colors: [], ...overrides };
}

describe('供应商规格展示', () => {
  it('同一印位在多种工艺下尺寸相同时合并成一行', () => {
    const view = buildSupplierSpecsView(specs({
      crafts: [
        { code: 'DTF', name: '白墨烫画', positions: [position({})] },
        { code: 'DTG', name: '白墨直喷', positions: [position({})] },
      ],
    }));
    expect(view.crafts).toEqual(['白墨烫画', '白墨直喷']);
    expect(view.printAreas).toEqual([
      { position: '正面 · 常规', widthCm: 38.1, heightCm: 48.26, crafts: ['白墨烫画', '白墨直喷'] },
    ]);
  });

  it('同一印位尺寸不同时各占一行', () => {
    const view = buildSupplierSpecsView(specs({
      crafts: [
        { code: 'DTF', name: '白墨烫画', positions: [position({})] },
        { code: 'DTG', name: '白墨直喷', positions: [position({ widthCm: 30 })] },
      ],
    }));
    expect(view.printAreas.map((row) => [row.widthCm, row.crafts])).toEqual([
      [38.1, ['白墨烫画']],
      [30, ['白墨直喷']],
    ]);
  });

  it('没有中文名时用英文名', () => {
    const view = buildSupplierSpecsView(specs({
      crafts: [{ code: 'DTF', name: 'DTF', positions: [position({ groupCn: null, nameCn: null })] }],
    }));
    expect(view.printAreas[0].position).toBe('Front · Regular');
  });

  it('厘米换算成英寸保留一位小数', () => {
    expect(cmToInches(35.56)).toBe(14);
    expect(cmToInches(48.26)).toBe(19);
  });
});
