-- ============================================================
-- 042: 批量单支持设计器做的产品
--
-- 设计器保存后建的是 sellable_product_instances 记录。把它加入批量单时，购物车行记下
-- 来自哪个产品记录（同一产品同一 SKU 再次加入时累加数量），设计图和预览图照旧放在
-- design_files（faces = 1），所以批量单页、结算、采购单详情、Admin CN Orders 都按
-- 「带设计的行」原样展示，采购单条目里也带上 product_instance_id。
-- 产品记录被删除时购物车行保留（设计文件已在行上），只是不再关联。
-- ============================================================

ALTER TABLE cn_cart_items
    ADD COLUMN IF NOT EXISTS product_instance_id UUID REFERENCES sellable_product_instances(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cn_cart_items_product_instance
    ON cn_cart_items (creator_id, product_instance_id) WHERE product_instance_id IS NOT NULL;
