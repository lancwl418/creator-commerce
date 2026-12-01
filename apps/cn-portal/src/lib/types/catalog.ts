import type { ErpProduct } from '@creator-commerce/shared/erp/types';

// ── 平台侧数据（来自 3 张薄表，见 migration 023） ──
export interface PlatformData {
  /** (sku, tier) → visible。缺行视为可见（文档 4.2：初始全开） */
  hiddenSkusForTier: Set<string>;
  /** sku → 有货。空 Map 视为「首次库存导入前」的引导态，不做库存过滤 */
  stock: Map<string, boolean>;
  /** sku → 起订量 */
  moq: Map<string, { minQty: number | null; minAmount: number | null }>;
  /** 供应商 id → 管理员自定义的显示名（cn_supplier_settings）；没有的供应商显示 ERP 原名 */
  supplierNames: Map<string, string>;
}

export interface CatalogItem {
  id: string;
  itemNo: string;
  name: string; // 英文原文（文档 5.3）
  imagePath: string | null; // ERP 原始路径，页面再拼图片代理 URL
  category: string;
  fromPrice: number | null; // 该等级最低价（起）
  maxPrice: number | null; // 该等级最高价
  inStock: boolean;
  moqQty: number | null;
  /** 默认供应商（ERP mainSupplierId）；ERP 没标时为 null */
  supplierId: string | null;
  /** 供应商显示名：管理员自定义优先，否则 ERP 原名 */
  supplierName: string | null;
}

/** 目录筛选用的供应商选项 */
export interface SupplierOption {
  id: string;
  name: string;
}

export interface CatalogResult {
  items: CatalogItem[];
}

export type SortKey = 'newest' | 'price_asc' | 'price_desc';

export interface CatalogFilters {
  category?: string; // 'all' 或空 = 不限
  supplier?: string; // 供应商 id；'all' 或空 = 不限
  priceMin?: number | null;
  priceMax?: number | null;
  sort?: SortKey;
}

export interface CatalogSearchParams {
  category?: string | string[];
  supplier?: string | string[];
  priceMin?: string | string[];
  priceMax?: string | string[];
  sort?: string | string[];
  page?: string | string[];
}

/** 筛选后的列表中的一页 */
export interface CatalogPage {
  items: CatalogItem[];
  /** 筛选后的产品总数 */
  total: number;
  pages: number;
  page: number;
}

export interface ProductDetailData {
  product: ErpProduct | null;
  data: PlatformData;
}

export interface ProductAttribute {
  label: string;
  value: string;
}

/** 价格明细表的一列：某工艺在某个印刷面数下的印花售价 */
export interface PriceTableColumn {
  craftName: string;
  faces: number;
}

export interface PriceTableRow {
  sizes: string;
  /** 该行覆盖的颜色；null 表示不分颜色 */
  colors: string | null;
  blankPrice: number | null;
  /** 与 columns 一一对应；该档没有这个工艺/面数时为 null */
  printPrices: (number | null)[];
}

/** 一个定价方案下，按「尺码档 × 色档」展开的价格明细 */
export interface PriceTableView {
  showBlankPrice: boolean;
  columns: PriceTableColumn[];
  rows: PriceTableRow[];
}

/** 详情页顶部的颜色选项：色块用该颜色的 SKU 图，没有图时用色值 */
export interface ProductColorOption {
  name: string;
  hex: string | null;
  /** ERP 原始图片路径 */
  imagePath: string | null;
}

export interface ProductDetailView {
  item: CatalogItem;
  images: string[];
  /** 颜色选项（按 SKU 顺序去重）；产品没有颜色维度时为空 */
  colors: ProductColorOption[];
  /** 其他属性（颜色、尺码另有展示，不在此列） */
  attributes: ProductAttribute[];
  priceTables: PriceTableView[];
  productionTime: string | number | null;
  shipFrom: string | null;
}

export interface CatalogPageProps {
  searchParams: Promise<CatalogSearchParams>;
}

export interface ProductDetailPageProps {
  params: Promise<{ id: string }>;
}
