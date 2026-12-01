'use server';

import { redirect } from 'next/navigation';
import { t } from '../i18n';
import { getListableSkus } from '../catalog';
import { getCreatedProductDetail, getProductDetail } from '../catalog.server';
import { isCompleteAddress, orderSubtotal, readAddress } from '../orders/bulk-order';
import { parseFaceUploads } from '../orders/design-upload';
import { uploadDesignFiles } from '../orders/upload-design-files';
import { buildBlankVariants } from '../products/blank-product';
import { buildSyncVariants } from '../products/product-sync';
import { getUploadableFaces } from '../products/print-faces';
import { requireSeller } from '../sellers/session';
import { createClient } from '../supabase/server';
import type { BulkOrderFormState, DesignFile } from '../types/bulk-order';
import { ERP_TEMPLATE_PREFIX } from '../products/blank-product';
import { getDesignPlacements, getMyProduct } from '../queries/my-products';
import { resolveOptionDimensions } from '@creator-commerce/shared/erp/options';
import { ensureDesignPreview } from '../products/design-preview.server';
import { cartToOrderItems, priceCartItems } from './pricing';
import { getCartItems } from './queries';

/**
 * 「加入批量单」：按数量把该产品的 variant 并入购物车。
 * 上传了设计的按设计行加入（每次一组新行，faces 面计价）；没传设计的按白板加入（同 SKU 累加）。
 */
export async function addToCart(_state: BulkOrderFormState, form: FormData): Promise<BulkOrderFormState> {
  const seller = await requireSeller();
  const erpProductId = String(form.get('erpProductId') ?? '');
  const { product, data } = await getProductDetail(erpProductId, seller);
  if (!product) return { error: t('detail.notFound') };

  const uploads = parseFaceUploads(form, getUploadableFaces(product), { required: false });
  if (!uploads.ok) return { error: t(uploads.error) };
  const faceCount = uploads.uploads.length;

  const listableSkus = getListableSkus(product, data);
  const variants = faceCount === 0
    ? buildBlankVariants(product, listableSkus)
    : buildSyncVariants(product, listableSkus, faceCount);
  if (variants.length === 0) return { error: t(faceCount === 0 ? 'order.error.designRequired' : 'order.error.noPriceForFaces') };

  const items: { sku_id: string; quantity: number }[] = [];
  for (const variant of variants) {
    const raw = String(form.get(`qty:${variant.skuId}`) ?? '').trim();
    if (!raw) continue;
    const quantity = Number(raw);
    if (!Number.isInteger(quantity) || quantity < 0) return { error: t('order.error.quantity') };
    if (quantity > 0) items.push({ sku_id: variant.skuId, quantity });
  }
  if (items.length === 0) return { error: t('order.error.noItems') };

  let designFiles: DesignFile[] | null = null;
  if (faceCount > 0) {
    try {
      designFiles = await uploadDesignFiles(seller.id, uploads.uploads);
    } catch (error) {
      console.error('[cn-portal] Design upload failed', error);
      return { error: t('order.error.upload') };
    }
  }

  const supabase = await createClient();
  const existing = await getCartItems(seller.id);
  const title = product.itemEnName || product.title || product.itemCnName;
  const rows = items.map(({ sku_id, quantity }) => {
    const variant = variants.find((v) => v.skuId === sku_id)!;
    // 白板行同 SKU 累加；带设计的行每次都是新行（同一 SKU 可以配不同设计）
    const current = faceCount === 0 ? existing.find((row) => row.sku_id === sku_id && row.faces === 0) : undefined;
    return {
      ...(current ? { id: current.id } : {}),
      creator_id: seller.id, erp_product_id: product.id, product_title: title,
      sku_id, sku: variant.sku, option1: variant.option1, option2: variant.option2, option3: variant.option3,
      quantity: (current?.quantity ?? 0) + quantity,
      design_files: designFiles, faces: faceCount,
    };
  });
  const { error } = await supabase.from('cn_cart_items').upsert(rows, { onConflict: 'id' });
  if (error) return { error: error.message };
  redirect('/cart?added=1');
}

/** 设计器产品只有一个设计面（正面）：按「空白件价 + 1 面印花价」计。 */
const DESIGNED_PRODUCT_FACES = 1;

/**
 * 把设计器做的产品（我的产品）按数量加入批量单。设计图 / 预览图取自产品记录，
 * 作为该行的 design_files；同一产品同一 SKU 再次加入时累加数量。
 */
export async function addDesignedProductToCart(_state: BulkOrderFormState, form: FormData): Promise<BulkOrderFormState> {
  const seller = await requireSeller();
  const row = await getMyProduct(seller.id, String(form.get('productId') ?? ''));
  if (!row) return { error: t('detail.notFound') };
  // 已建的产品按上游约定用 getCreatedProductDetail（不受当前供应商可见范围影响）。
  const { product, data } = await getCreatedProductDetail((row.product_template_id ?? '').replace(ERP_TEMPLATE_PREFIX, ''));
  if (!product) return { error: t('detail.notFound') };

  const variants = buildSyncVariants(product, getListableSkus(product, data), DESIGNED_PRODUCT_FACES);
  if (variants.length === 0) return { error: t('order.error.noPriceForFaces') };
  const preview = row.preview_urls?.[0] ?? null;
  const designUrl = row.design_artwork_urls?.[0] ?? preview;
  if (!designUrl) return { error: t('cart.error.noDesign') };

  const items: { sku_id: string; quantity: number }[] = [];
  for (const variant of variants) {
    const raw = String(form.get(`qty:${variant.skuId}`) ?? '').trim();
    if (!raw) continue;
    const quantity = Number(raw);
    if (!Number.isInteger(quantity) || quantity < 0) return { error: t('order.error.quantity') };
    if (quantity > 0) items.push({ sku_id: variant.skuId, quantity });
  }
  if (items.length === 0) return { error: t('order.error.noItems') };

  // 每个下单的颜色一张效果图（图案叠在该颜色的产品图上）。只合成这次用到的颜色；
  // 合成失败不挡加单，退回保存时的那张预览图。
  const colorKey = resolveOptionDimensions(product).find((d) => d.isColor)?.key;
  const orderedVariants = items.map(({ sku_id }) => variants.find((v) => v.skuId === sku_id)!);
  const previewByColor = new Map<string, string | null>();
  const placements = await getDesignPlacements(row.id, row.design_artwork_urls);
  await Promise.all([...new Set(orderedVariants.map((v) => (colorKey ? v[colorKey] : null) ?? ''))].map(async (color) => {
    const ready = row.variant_preview_urls?.[color];
    const baseImage = orderedVariants.find((v) => ((colorKey ? v[colorKey] : null) ?? '') === color && v.skuImage)?.skuImage;
    let url: string | null = ready ?? null;
    if (!url && placements && baseImage) {
      try {
        url = await ensureDesignPreview(row.id, baseImage, placements);
      } catch (error) {
        console.error('[cn-portal] Design preview failed', error);
      }
    }
    previewByColor.set(color, url ?? preview);
  }));
  const designFilesFor = (variant: (typeof variants)[number]): DesignFile[] => [{
    face: 'front', design_url: designUrl,
    preview_url: previewByColor.get((colorKey ? variant[colorKey] : null) ?? '') ?? preview,
  }];
  const existing = await getCartItems(seller.id);
  const title = row.title || product.itemEnName || product.title || product.itemCnName;
  const rows = items.map(({ sku_id, quantity }) => {
    const variant = variants.find((v) => v.skuId === sku_id)!;
    const current = existing.find((item) => item.product_instance_id === row.id && item.sku_id === sku_id);
    return {
      ...(current ? { id: current.id } : {}),
      creator_id: seller.id, erp_product_id: product.id, product_title: title,
      sku_id, sku: variant.sku, option1: variant.option1, option2: variant.option2, option3: variant.option3,
      quantity: (current?.quantity ?? 0) + quantity,
      design_files: designFilesFor(variant), faces: DESIGNED_PRODUCT_FACES, product_instance_id: row.id,
    };
  });
  const supabase = await createClient();
  // 有 id 的是更新、没 id 的是新增：分开写，避免同一批里 id 有无不一致。
  const updates = rows.filter((r) => 'id' in r);
  const inserts = rows.filter((r) => !('id' in r));
  if (updates.length > 0) {
    const { error } = await supabase.from('cn_cart_items').upsert(updates, { onConflict: 'id' });
    if (error) return { error: error.message };
  }
  if (inserts.length > 0) {
    const { error } = await supabase.from('cn_cart_items').insert(inserts);
    if (error) return { error: error.message };
  }
  redirect('/cart?added=1');
}

export async function updateCartItem(form: FormData): Promise<void> {
  const seller = await requireSeller();
  const id = String(form.get('id') ?? '');
  const quantity = Number(form.get('quantity'));
  const supabase = await createClient();
  if (!Number.isInteger(quantity) || quantity <= 0) {
    await supabase.from('cn_cart_items').delete().eq('id', id).eq('creator_id', seller.id);
  } else {
    await supabase.from('cn_cart_items').update({ quantity }).eq('id', id).eq('creator_id', seller.id);
  }
  redirect('/cart');
}

export async function removeCartItem(form: FormData): Promise<void> {
  const seller = await requireSeller();
  const supabase = await createClient();
  await supabase.from('cn_cart_items').delete().eq('id', String(form.get('id') ?? '')).eq('creator_id', seller.id);
  redirect('/cart');
}

/** 购物车结算：所有有价的行合成一张多产品采购单（待确认），清空购物车。 */
export async function checkoutCart(_state: BulkOrderFormState, form: FormData): Promise<BulkOrderFormState> {
  const seller = await requireSeller();
  const priced = await priceCartItems(await getCartItems(seller.id), seller);
  const unpriced = priced.filter((item) => item.unit_cost == null);
  if (unpriced.length > 0) return { error: t('cart.error.unpriced', 'zh', { skus: unpriced.map((i) => i.sku).join(', ') }), address: readAddress(form) };
  const items = cartToOrderItems(priced);
  if (items.length === 0) return { error: t('cart.error.empty') };
  const address = readAddress(form);
  if (!isCompleteAddress(address)) return { error: t('order.error.address'), address };

  const supabase = await createClient();
  const { data: created, error } = await supabase
    .from('cn_bulk_orders')
    .insert({
      creator_id: seller.id,
      order_type: items.some((item) => (item.faces ?? 0) > 0) ? 'designed' : 'blank',
      erp_product_id: null, product_title: null,
      items, subtotal: orderSubtotal(items), currency: 'USD', shipping_address: address,
      note: String(form.get('note') ?? '').trim() || null,
    })
    .select('id')
    .single<{ id: string }>();
  if (error || !created) return { error: error?.message ?? t('order.error.generic'), address };
  await supabase.from('cn_cart_items').delete().eq('creator_id', seller.id);
  redirect(`/orders/bulk/${created.id}?created=1`);
}
