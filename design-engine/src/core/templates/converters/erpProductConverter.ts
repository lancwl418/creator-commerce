import type { ErpProduct, ErpProductImage } from '@/types/erp-product';
import type { ProductTemplate, ProductView } from '@/types/product';
import { resolveErpImageUrl } from '@/lib/erpImageUrl';

const DEFAULT_MOCKUP_WIDTH = 800;
const DEFAULT_MOCKUP_HEIGHT = 800;
const DEFAULT_PHYSICAL_WIDTH = 11;
const DEFAULT_PHYSICAL_HEIGHT = 11;
const DEFAULT_MIN_DPI = 150;
const PRINTABLE_AREA_RATIO = 0.6;

/** Extract unique color variants with their mockup images from SKU list */
function extractColorVariants(product: ErpProduct): { color: string; imageUrl: string; rawImagePath: string }[] {
  const seen = new Set<string>();
  const variants: { color: string; imageUrl: string; rawImagePath: string }[] = [];

  for (const sku of product.prodSkuList ?? []) {
    // Try option1 first (often color), then option2
    const color = sku.option1 || sku.option2;
    if (!color || !sku.skuImage || seen.has(color)) continue;
    seen.add(color);
    variants.push({
      color,
      imageUrl: resolveErpImageUrl(sku.skuImage),  // Browser proxy URL (for CORS)
      rawImagePath: sku.skuImage,                   // Original ERP path (for server-side fetch)
    });
  }

  return variants;
}

export function convertErpProduct(product: ErpProduct): ProductTemplate | null {
  const colorVariants = extractColorVariants(product);

  // If ERP operators have already configured a print template via the embed
  // tool, use it verbatim — this is the source of truth for mockups and
  // printable areas. Falls through to the default-image flow only when not set.
  // Prefer English name, fallback to Chinese
  const productName = product.itemEnName || product.itemCnName || product.title;
  const productDescription = product.description || '';

  // Collect product-level images (not SKU images)
  const productImages = (product.prodImageList || []).map(img => ({
    id: img.id,
    url: resolveErpImageUrl(img.picSrc),
    rawPath: img.picSrc,
    isMain: img.isMain === 1,
    position: img.position,
  }));

  if (product.printTemplate?.views?.length) {
    const pt = product.printTemplate;
    return {
      id: `erp-${product.id}`,
      type: product.productType || 'erp',
      name: productName,
      description: productDescription,
      views: pt.views,
      defaultViewId: pt.views[0].id,
      metadata: {
        source: 'erp',
        erpProductId: product.id,
        itemNo: product.itemNo,
        itemEnName: product.itemEnName || null,
        itemCnName: product.itemCnName || null,
        price: product.prodSkuList?.[0]?.price ?? null,
        vendor: product.vendor,
        productImages,
        productRects: pt.productRects,
        colorVariants,
      },
    };
  }

  let imageList: ErpProductImage[] = product.prodImageList ?? [];

  // Fallback to mainPic if no image list
  if (imageList.length === 0 && product.mainPic) {
    imageList = [
      {
        id: 'main',
        picSrc: product.mainPic,
        isMain: 1,
        position: 0,
        altText: '',
        itemNo: product.itemNo,
      },
    ];
  }

  if (imageList.length === 0) return null;

  const paWidth = Math.round(DEFAULT_MOCKUP_WIDTH * PRINTABLE_AREA_RATIO);
  const paHeight = Math.round(DEFAULT_MOCKUP_HEIGHT * PRINTABLE_AREA_RATIO);
  const paX = Math.round((DEFAULT_MOCKUP_WIDTH - paWidth) / 2);
  const paY = Math.round((DEFAULT_MOCKUP_HEIGHT - paHeight) / 2);

  // No print template configured yet: design on the product's front image only.
  // The other gallery images (model shots, details) are not print surfaces, so
  // they stay out of the views; they are still passed along in productImages.
  const frontImage =
    imageList.find((img) => product.mainPic && img.picSrc === product.mainPic) ??
    imageList.find((img) => img.isMain === 1) ??
    imageList[0];

  const views: ProductView[] = [frontImage].map((img) => ({
    id: `erp-${product.id}-img-${img.id}`,
    label: 'Front',
    mockupImageUrl: resolveErpImageUrl(img.picSrc),
    mockupWidth: DEFAULT_MOCKUP_WIDTH,
    mockupHeight: DEFAULT_MOCKUP_HEIGHT,
    printableArea: {
      shape: { type: 'rect' as const },
      x: paX,
      y: paY,
      width: paWidth,
      height: paHeight,
      physicalWidthInches: DEFAULT_PHYSICAL_WIDTH,
      physicalHeightInches: DEFAULT_PHYSICAL_HEIGHT,
      minDPI: DEFAULT_MIN_DPI,
    },
  }));

  return {
    id: `erp-${product.id}`,
    type: product.productType || 'erp',
    name: productName,
    description: productDescription,
    views,
    defaultViewId: views[0].id,
    metadata: {
      source: 'erp',
      erpProductId: product.id,
      itemNo: product.itemNo,
      itemEnName: product.itemEnName || null,
      itemCnName: product.itemCnName || null,
      price: product.prodSkuList?.[0]?.price ?? null,
      vendor: product.vendor,
      productImages,
      colorVariants,
    },
  };
}

export function convertErpProducts(products: ErpProduct[]): ProductTemplate[] {
  return products
    .map(convertErpProduct)
    .filter((t): t is ProductTemplate => t !== null);
}
