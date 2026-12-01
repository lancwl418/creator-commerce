import { createClient } from '../supabase/server';
import type { DescriptionBlock, ProductContent } from '../types/product-content';

interface ProductContentRow {
  overview: DescriptionBlock[] | null;
  features: DescriptionBlock[] | null;
  specs: DescriptionBlock[] | null;
  size_fit: DescriptionBlock[] | null;
  print_guide: DescriptionBlock[] | null;
  care: DescriptionBlock[] | null;
  faq: DescriptionBlock[] | null;
}

/** 某个 ERP 产品分字段存的内容；没有行时返回 null（调用方现拆 ERP 描述）。 */
export async function loadProductContent(erpProductId: string): Promise<ProductContent | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('cn_product_content')
    .select('overview, features, specs, size_fit, print_guide, care, faq')
    .eq('erp_product_id', erpProductId)
    .maybeSingle<ProductContentRow>();
  if (error) throw new Error(`Failed to load product content: ${error.message}`);
  if (!data) return null;
  return {
    overview: data.overview ?? [],
    features: data.features ?? [],
    specs: data.specs ?? [],
    sizeFit: data.size_fit ?? [],
    printGuide: data.print_guide ?? [],
    care: data.care ?? [],
    faq: data.faq ?? [],
  };
}
