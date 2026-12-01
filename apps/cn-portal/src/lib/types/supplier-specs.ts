// 供应商规格补充（表 cn_supplier_product_specs，migration 040）。
// ERP 产品没有的非价格信息，由 scripts/sync-fp-product-specs.mjs 从供应商系统同步。

export interface SupplierPrintPosition {
  /** 供应商系统的印位代码（下单时用） */
  printCode: string;
  /** 所属部位，如 Front / Back */
  group: string;
  groupCn: string | null;
  /** 部位内的位置，如 Regular / Left Chest */
  name: string;
  nameCn: string | null;
  /** 可印区域，厘米；供应商没给时为 null */
  widthCm: number | null;
  heightCm: number | null;
}

export interface SupplierCraft {
  /** 工艺代码，如 DTF / DTG */
  code: string;
  name: string;
  positions: SupplierPrintPosition[];
}

export interface SupplierSizeSpec {
  /** 尺码，ERP 的写法 */
  size: string;
  lengthCm: number | null;
  widthCm: number | null;
  heightCm: number | null;
  weightG: number | null;
}

export interface SupplierColor {
  erpColor: string;
  supplierColor: string;
  supplierColorCn: string | null;
  hex: string | null;
  imageUrl: string | null;
}

export interface SupplierProductSpecs {
  erpProductId: string;
  styleCode: string;
  season: string | null;
  crafts: SupplierCraft[];
  sizeSpecs: SupplierSizeSpec[];
  colors: SupplierColor[];
}

// ── 详情页展示模型 ──

/** 可印区域表的一行：一个印位 + 支持它的工艺 */
export interface PrintAreaRow {
  position: string;
  widthCm: number | null;
  heightCm: number | null;
  crafts: string[];
}

export interface SupplierSpecsView {
  season: string | null;
  crafts: string[];
  printAreas: PrintAreaRow[];
  sizeSpecs: SupplierSizeSpec[];
  colors: SupplierColor[];
}
