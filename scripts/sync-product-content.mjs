#!/usr/bin/env node
/**
 * 把 ERP 产品描述按小标题拆成独立字段，写入 cn_product_content（migration 041）。
 *
 * 用法（需要 Node 22.18+ / 24，直接加载 .ts）:
 *   node scripts/sync-product-content.mjs --dry   # 只统计，不写库
 *   node scripts/sync-product-content.mjs         # 写库，可重复执行
 *
 * - 范围：ERP 里审核通过（status = 2）且有描述的全部产品。
 * - edited = true 的行是人工改过的，不覆盖。
 * - 拆分规则和详情页现拆用的是同一个函数（apps/cn-portal/src/lib/products/product-content.ts）。
 *
 * 根目录 .env 需要: DATABASE_URL、ERP_API_BASE_URL、ERP_APP_KEY、ERP_SECRET_KEY
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { isEmptyProductContent, splitDescription } from '../apps/cn-portal/src/lib/products/product-content.ts';

const DRY = process.argv.includes('--dry');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split('\n')) {
  const m = line.match(/^([^#=]+)=(.*)$/);
  if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
}
function env(name) {
  const v = process.env[name]?.trim();
  if (!v) throw new Error(`Missing environment variable: ${name}`);
  return v;
}

async function erpPage(pageNo) {
  const ts = String(Date.now());
  const appKey = env('ERP_APP_KEY');
  const signature = crypto.createHash('md5').update(appKey + env('ERP_SECRET_KEY') + ts).digest('hex');
  const url = `${env('ERP_API_BASE_URL').replace(/\/$/, '')}/openapi/call/K5iOWd6y?pageNo=${pageNo}&pageSize=100`;
  const res = await fetch(url, { headers: { appkey: appKey, signature, timestamp: ts } });
  const json = await res.json();
  if (!json.success || !json.result) throw new Error(`ERP: ${json.message || res.status}`);
  return json.result;
}
async function loadApprovedProducts() {
  const first = await erpPage(1);
  let records = first.records ?? first.list ?? [];
  const pages = first.pages ?? Math.ceil((first.total ?? records.length) / 100);
  for (let i = 2; i <= pages; i++) {
    const page = await erpPage(i);
    records = records.concat(page.records ?? page.list ?? []);
  }
  return records.filter((p) => Number(p.status) === 2);
}

const COLUMNS = { overview: 'overview', features: 'features', specs: 'specs', sizeFit: 'size_fit', printGuide: 'print_guide', care: 'care', faq: 'faq' };

async function main() {
  const products = await loadApprovedProducts();
  const rows = [];
  const filled = Object.fromEntries(Object.keys(COLUMNS).map((key) => [key, 0]));
  for (const product of products) {
    const content = splitDescription(product.description);
    if (isEmptyProductContent(content)) continue;
    for (const key of Object.keys(COLUMNS)) if (content[key].length) filled[key]++;
    rows.push({ id: product.id, content });
  }
  console.log(`审核通过 ${products.length} 个，有描述 ${rows.length} 个`);
  console.log('各字段有内容的产品数:', filled);
  if (DRY) {
    console.log('--dry：未写入');
    return;
  }

  const fields = Object.keys(COLUMNS);
  const columns = fields.map((key) => COLUMNS[key]);
  const client = new pg.Client({ connectionString: env('DATABASE_URL') });
  await client.connect();
  let written = 0;
  try {
    await client.query('BEGIN');
    for (const row of rows) {
      const result = await client.query(
        `INSERT INTO cn_product_content (erp_product_id, ${columns.join(', ')}, synced_at)
         VALUES ($1, ${columns.map((_, i) => `$${i + 2}::jsonb`).join(', ')}, now())
         ON CONFLICT (erp_product_id) DO UPDATE SET
           ${columns.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}, synced_at = now()
         WHERE cn_product_content.edited = false`,
        [row.id, ...fields.map((key) => JSON.stringify(row.content[key]))]
      );
      written += result.rowCount;
    }
    await client.query('COMMIT');
    console.log(`已写入 ${written} 行（跳过人工改过的 ${rows.length - written} 行）`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
