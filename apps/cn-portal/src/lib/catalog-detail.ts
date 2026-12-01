import type { ErpProduct } from '@creator-commerce/shared/erp/types';
import { resolveOptionDimensions } from '@creator-commerce/shared/erp/options';
import { type TierPriceRow, resolveTierPriceTables } from '@creator-commerce/shared/erp/pricing';
import type {
  CatalogItem, PlatformData, PriceTableColumn, PriceTableView, ProductAttribute, ProductColorOption,
  ProductDetailView,
} from './types/catalog';
import { CN_PRICE_TIER, getListableSkus } from './catalog';

function distinct(values: (string | null | undefined)[]): string[] {
  return Array.from(new Set(values.filter((v): v is string => !!v)));
}

const LIST_SEPARATOR = ' / ';

/** 把一个定价方案的档位明细整理成表格：列为各工艺 × 面数，行为各「尺码档 × 色档」。 */
export function buildPriceTableView(rows: TierPriceRow[]): PriceTableView {
  const columns: PriceTableColumn[] = [];
  for (const row of rows) {
    for (const craft of row.prints) {
      for (const face of craft.faces) {
        if (!columns.some((c) => c.craftName === craft.craftName && c.faces === face.faces)) {
          columns.push({ craftName: craft.craftName, faces: face.faces });
        }
      }
    }
  }
  // 同一工艺的列相邻，面数升序；工艺之间保持首次出现的顺序。
  const craftOrder = [...new Set(columns.map((c) => c.craftName))];
  columns.sort((a, b) =>
    craftOrder.indexOf(a.craftName) - craftOrder.indexOf(b.craftName) || a.faces - b.faces
  );

  return {
    // 所有档位都没有空白衣售价（未报价或为 0）时不显示这一列。
    showBlankPrice: rows.some((row) => row.blankPrice != null && row.blankPrice > 0),
    columns,
    rows: rows.map((row) => ({
      sizes: row.sizes.join(LIST_SEPARATOR) || row.sizeTier,
      colors: row.colors.join(LIST_SEPARATOR) || row.colorTier,
      blankPrice: row.blankPrice,
      printPrices: columns.map((column) =>
        row.prints
          .find((craft) => craft.craftName === column.craftName)
          ?.faces.find((face) => face.faces === column.faces)?.price ?? null
      ),
    })),
  };
}

export function buildProductDetailView(
  product: ErpProduct,
  item: CatalogItem,
  data: PlatformData
): ProductDetailView {
  const skus = getListableSkus(product, data);
  // 图集
  const images = distinct([
    product.mainPic,
    ...(product.prodImageList ?? []).map((i) => i.picSrc),
  ]);

  // 属性表（英文原文，文档 5.3）：每个变体维度一行，值取可上架 SKU 并去重。
  // 颜色维度单独做成顶部的颜色选项（带色块 / 该色的图），不进属性表；
  // 尺码在批量下单的数量框和规格参数里已经有，也不进属性表。
  const attrs: ProductAttribute[] = [];
  const colors: ProductColorOption[] = [];
  resolveOptionDimensions(product).forEach((dimension, index) => {
    const values = distinct(skus.map((s) => s[dimension.key]));
    if (dimension.isColor) {
      const hexByName = new Map(
        (product.options?.[index]?.values ?? []).map((v) => [v.name.trim().toLowerCase(), v.hex?.trim() || null])
      );
      for (const name of values) {
        colors.push({
          name,
          hex: hexByName.get(name.trim().toLowerCase()) ?? null,
          imagePath: skus.find((s) => s[dimension.key] === name && s.skuImage)?.skuImage ?? null,
        });
      }
    } else if (!dimension.isSize && values.length) {
      attrs.push({ label: dimension.name, value: values.join(', ') });
    }
  });
  if (product.weight != null)
    attrs.push({ label: 'Weight', value: String(product.weight) });

  return {
    item,
    images,
    colors,
    attributes: attrs,
    priceTables: resolveTierPriceTables(product, CN_PRICE_TIER, skus).map(buildPriceTableView),
    productionTime: product.productionTime ?? null,
    shipFrom: product.shipFrom ?? null,
  };
}
