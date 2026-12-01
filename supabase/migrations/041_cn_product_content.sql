-- ============================================================
-- 041: cn-portal 产品内容分字段存储
--
-- ERP 的产品描述是一整段 HTML（概述 / Features / Specs / Size & Fit / Print Guide / FAQ 混在一起）。
-- 详情页按 tab 分开展示，所以拆成独立字段存在平台侧，每个字段可以单独维护。
-- 字段内容是纯文本块数组（DescriptionBlock[]：heading / paragraph / list / table），不存 HTML。
--
-- 由 scripts/sync-product-content.mjs 从 ERP 描述拆分写入；edited = true 的行是人工改过的，
-- 同步脚本不覆盖。没有行的产品，详情页直接现拆 ERP 描述。
-- ============================================================

CREATE TABLE IF NOT EXISTS cn_product_content (
    -- ERP 产品 id（products.id）
    erp_product_id  TEXT PRIMARY KEY,
    -- 概述（第一个小标题之前的内容，以及认不出的小节）
    overview        JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 卖点 Features
    features        JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 规格 Specs
    specs           JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 尺码 Size & Fit
    size_fit        JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 印制指南 Print Guide
    print_guide     JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 洗护 Use & Care
    care            JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 常见问题 FAQ
    faq             JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- 人工改过：同步脚本不再覆盖这一行
    edited          BOOLEAN NOT NULL DEFAULT false,
    synced_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS cn_product_content_updated_at ON cn_product_content;
CREATE TRIGGER cn_product_content_updated_at
    BEFORE UPDATE ON cn_product_content
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE cn_product_content ENABLE ROW LEVEL SECURITY;

-- 登录用户都能读；只有管理员能写。同步脚本走数据库直连，不受 RLS 限制。
DROP POLICY IF EXISTS "cn_product_content_select_authenticated" ON cn_product_content;
CREATE POLICY "cn_product_content_select_authenticated" ON cn_product_content
    FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "cn_product_content_admin_write" ON cn_product_content;
CREATE POLICY "cn_product_content_admin_write" ON cn_product_content
    FOR ALL USING (is_admin()) WITH CHECK (is_admin());
