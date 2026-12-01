import { createClient } from '../supabase/server';
import type {
  SupplierColor, SupplierCraft, SupplierProductSpecs, SupplierSizeSpec,
} from '../types/supplier-specs';

interface SupplierSpecsRow {
  erp_product_id: string;
  style_code: string;
  season: string | null;
  crafts: SupplierCraft[] | null;
  size_specs: SupplierSizeSpec[] | null;
  colors: SupplierColor[] | null;
}

/** 某个 ERP 产品的供应商规格补充；没同步过的产品返回 null。 */
export async function loadSupplierSpecs(erpProductId: string): Promise<SupplierProductSpecs | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('cn_supplier_product_specs')
    .select('erp_product_id, style_code, season, crafts, size_specs, colors')
    .eq('erp_product_id', erpProductId)
    .maybeSingle<SupplierSpecsRow>();
  if (error) throw new Error(`Failed to load supplier specs: ${error.message}`);
  if (!data) return null;
  return {
    erpProductId: data.erp_product_id,
    styleCode: data.style_code,
    season: data.season,
    crafts: data.crafts ?? [],
    sizeSpecs: data.size_specs ?? [],
    colors: data.colors ?? [],
  };
}
