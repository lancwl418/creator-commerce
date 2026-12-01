-- ============================================================
-- 040: cn-portal 供应商规格补充表
--
-- ERP 产品缺的非价格信息（可印区域尺寸、印位明细、支持的工艺、包装尺寸、季节、
-- 供应商颜色叫法）从供应商自己的系统补。ERP 对本项目只读，所以存在平台侧，
-- 详情页读 ERP 产品时按 erp_product_id 叠加显示。
--
-- 目前只有鑫飞扬（FP ERP Open API）一个来源，由 scripts/sync-fp-product-specs.mjs
-- 写入；价格和库存不在此表（价格以 ERP 定价组为准，库存暂不接）。
-- ============================================================

CREATE TABLE IF NOT EXISTS cn_supplier_product_specs (
    -- ERP 产品 id（products.id）
    erp_product_id      TEXT PRIMARY KEY,
    -- ERP 供应商 id（products.mainSupplierId）
    supplier_id         TEXT NOT NULL,
    -- 款号：ERP styleCode = 供应商系统的 productNo
    style_code          TEXT NOT NULL,
    -- 数据来源，如 'fp'
    source              TEXT NOT NULL,
    -- 供应商系统里的产品 id / 名称，便于对照
    source_product_id   TEXT,
    source_product_name TEXT,
    -- 季节，如 'ALL/四季'
    season              TEXT,
    -- 支持的工艺及各印位的可印区域：
    -- [{ code, name, positions: [{ printCode, group, groupCn, name, nameCn, widthCm, heightCm }] }]
    crafts              JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 按尺码的包装尺寸与重量（尺码用 ERP 的写法）：
    -- [{ size, lengthCm, widthCm, heightCm, weightG }]
    size_specs          JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 能和 ERP 颜色对上的供应商颜色：
    -- [{ erpColor, supplierColor, supplierColorCn, hex, imageUrl }]
    colors              JSONB NOT NULL DEFAULT '[]'::jsonb,
    synced_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cn_supplier_product_specs_supplier_idx
    ON cn_supplier_product_specs (supplier_id);

DROP TRIGGER IF EXISTS cn_supplier_product_specs_updated_at ON cn_supplier_product_specs;
CREATE TRIGGER cn_supplier_product_specs_updated_at
    BEFORE UPDATE ON cn_supplier_product_specs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE cn_supplier_product_specs ENABLE ROW LEVEL SECURITY;

-- 登录用户都能读（详情页要用）；只有管理员能写。同步脚本走数据库直连，不受 RLS 限制。
DROP POLICY IF EXISTS "cn_supplier_product_specs_select_authenticated" ON cn_supplier_product_specs;
CREATE POLICY "cn_supplier_product_specs_select_authenticated" ON cn_supplier_product_specs
    FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "cn_supplier_product_specs_admin_write" ON cn_supplier_product_specs;
CREATE POLICY "cn_supplier_product_specs_admin_write" ON cn_supplier_product_specs
    FOR ALL USING (is_admin()) WITH CHECK (is_admin());
