-- ============================================================
-- 043: Promo 设计工具的版本记录
--
-- Promo 设计器（design-engine 的 /embed/promo）给 promo 网站的 sales 用：
-- 打开某个产品的首图做设计，每次保存存成一个带名字的版本（如 PO123 - ACME - v2）。
--   * base_type = product：在产品首图上做的，按 (product_source, product_id) 归到该产品下
--   * base_type = custom ：sales 自己上传的底图，只存在自己账号里，不进产品管理
-- 每个 sales 只能看到自己的版本：所有读写都按 (org, sales_id) 过滤。
-- sales_id / org 来自宿主系统签名的 token，不是本库的 creators / auth 用户。
-- 只由 design-engine 服务端用 service role 访问，开 RLS 且不建策略 = 前端 anon key 读不到。
-- 图片（设计图层、缩略图、自定义底图）放 R2，这里只存链接。
-- ============================================================

CREATE TABLE IF NOT EXISTS promo_design_versions (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org            TEXT NOT NULL DEFAULT 'default',
    sales_id       TEXT NOT NULL,
    sales_name     TEXT,
    name           TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
    base_type      TEXT NOT NULL CHECK (base_type IN ('product', 'custom')),
    product_source TEXT,
    product_id     TEXT,
    base_image_url TEXT,
    base_width     INT,
    base_height    INT,
    design         JSONB NOT NULL,
    thumbnail_url  TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT promo_design_versions_base_check CHECK (
        (base_type = 'product' AND product_id IS NOT NULL AND product_source IS NOT NULL)
        OR (base_type = 'custom' AND base_image_url IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_promo_versions_product
    ON promo_design_versions (org, sales_id, product_source, product_id, created_at DESC)
    WHERE base_type = 'product';

CREATE INDEX IF NOT EXISTS idx_promo_versions_custom
    ON promo_design_versions (org, sales_id, created_at DESC)
    WHERE base_type = 'custom';

ALTER TABLE promo_design_versions ENABLE ROW LEVEL SECURITY;
