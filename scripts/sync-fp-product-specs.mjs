#!/usr/bin/env node
/**
 * 把鑫飞扬（FP ERP Open API）的非价格规格同步到 cn_supplier_product_specs（migration 040）。
 *
 * 用法:
 *   node scripts/sync-fp-product-specs.mjs --dry   # 只打印对照结果，不写库
 *   node scripts/sync-fp-product-specs.mjs         # 写库（按 erp_product_id upsert，可重复执行）
 *
 * 根目录 .env 需要:
 *   DATABASE_URL、ERP_API_BASE_URL、ERP_APP_KEY、ERP_SECRET_KEY
 *   FP_API_URL（带 /ecommerce 前缀）、FP_XINFEIYANG_APP_KEY、FP_XINFEIYANG_SECRET_KEY
 *
 * 对照规则:
 *   - 产品：ERP styleCode = FP productNo（忽略大小写），只处理主供应商是鑫飞扬的 ERP 产品。
 *   - 尺码：按写法归一（XXL=2XL、NB=Newborn）后对应，包装尺寸按尺码存。
 *   - 颜色：只收名字能对上的（忽略大小写和空格）。两边叫法不同的颜色
 *     （如 ERP grey / FP Charcoal）需要人工对照表，这里不猜。
 *   - 价格、库存不同步。
 *
 * FP 接口的入参以实测为准（多传/少传字段都会「验签不通过」）:
 *   querySpuList {pageNum,pageSize} · querySpuInfo {spuIds} · 限流约 1 次/秒
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DRY = process.argv.includes('--dry');
/** ERP 里「鑫飞扬美履」的供应商 id */
const SUPPLIER_ID = '2074886351039840257';
const SOURCE = 'fp';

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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── ERP ──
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
async function loadErpProducts() {
  const first = await erpPage(1);
  let records = first.records ?? first.list ?? [];
  const pages = first.pages ?? Math.ceil((first.total ?? records.length) / 100);
  for (let i = 2; i <= pages; i++) {
    const page = await erpPage(i);
    records = records.concat(page.records ?? page.list ?? []);
  }
  return records.filter((p) => p.mainSupplierId === SUPPLIER_ID);
}

// ── FP ──
function flatten(value, prefix = '', out = {}) {
  if (value === null || value === undefined) return out;
  if (Array.isArray(value)) {
    value.forEach((item, i) => flatten(item, prefix === '' ? `[${i}]` : `${prefix}[${i}]`, out));
  } else if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix === '' ? k : `${prefix}.${k}`, out);
  } else {
    out[prefix] = String(value);
  }
  return out;
}
async function fp(endpoint, payload) {
  const body = {
    ...payload,
    appKey: env('FP_XINFEIYANG_APP_KEY'),
    timestamp: Date.now(),
    requestId: `ccm_${crypto.randomUUID().replace(/-/g, '').slice(0, 28)}`,
  };
  const flat = flatten(body);
  const signText = Object.keys(flat).sort().map((k) => `${k}=${flat[k]}`).join('&');
  body.signature = crypto.createHmac('sha256', env('FP_XINFEIYANG_SECRET_KEY')).update(signText, 'utf8').digest('base64');
  const res = await fetch(`${env('FP_API_URL').replace(/\/+$/, '')}/openApi/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.successFlag) throw new Error(`FP ${endpoint}: ${json.message || json.errorCode}`);
  await sleep(1300); // 限流
  return json.data;
}
async function loadFpProducts() {
  const ids = [];
  for (let pageNum = 1; ; pageNum++) {
    const page = await fp('querySpuList', { pageNum, pageSize: 50 });
    ids.push(...(page.records ?? []).map((p) => p.id));
    if (pageNum >= (page.pages ?? 1)) break;
  }
  const products = [];
  for (let i = 0; i < ids.length; i += 10) {
    products.push(...(await fp('querySpuInfo', { spuIds: ids.slice(i, i + 10) })));
  }
  return products;
}

// ── 对照 ──
const normText = (s) => String(s ?? '').toLowerCase().replace(/[\s_-]+/g, '');
const SIZE_ALIASES = { xxl: '2xl', xxxl: '3xl', xxxxl: '4xl', xxxxxl: '5xl', nb: 'newborn' };
function normSize(s) {
  const n = normText(s);
  return SIZE_ALIASES[n] ?? n;
}
function parseJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}
function mostCommon(values) {
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** ERP 产品的颜色 / 尺码取值：options[] 标了 isColor / isSize 的维度对应 SKU 的 option{i+1}。 */
function erpDimensionValues(product, flag) {
  const index = (product.options ?? []).findIndex((o) => o[flag]);
  const key = index >= 0 ? `option${index + 1}` : flag === 'isColor' ? 'option1' : 'option2';
  return [...new Set((product.prodSkuList ?? []).map((s) => s[key]).filter(Boolean))];
}

function buildRow(erp, fpProduct) {
  const skcs = fpProduct.skcInfoResponses ?? [];

  const crafts = (fpProduct.productProcessVOS ?? []).map((process) => ({
    code: process.productProcessCode,
    name: process.productProcessName,
    positions: (process.productPositions ?? []).flatMap((group) =>
      (group.children ?? []).map((pos) => ({
        printCode: pos.positionId,
        group: group.positionNameEn,
        groupCn: group.positionNameCn,
        name: pos.positionNameEn,
        nameCn: pos.positionNameCn,
        widthCm: pos.blueMaskWidth ?? null,
        heightCm: pos.blueMaskHeight ?? null,
      }))
    ),
  }));

  // 包装尺寸按尺码归并（同尺码不同颜色偶有 1g 的差异，取出现最多的一组）。
  const bySize = new Map();
  for (const skc of skcs) {
    for (const sku of skc.skuInfoResponses ?? []) {
      const size = parseJson(sku.productSpecificationJson, {}).specificationCode;
      if (!size) continue;
      const list = bySize.get(normSize(size)) ?? [];
      list.push(JSON.stringify([sku.length, sku.width, sku.height, sku.weight]));
      bySize.set(normSize(size), list);
    }
  }
  const sizeSpecs = [];
  const unmatchedSizes = [];
  for (const size of erpDimensionValues(erp, 'isSize')) {
    const dims = bySize.get(normSize(size));
    if (!dims) {
      unmatchedSizes.push(size);
      continue;
    }
    const [lengthCm, widthCm, heightCm, weightG] = JSON.parse(mostCommon(dims));
    sizeSpecs.push({ size, lengthCm, widthCm, heightCm, weightG });
  }

  const fpColors = new Map(skcs.map((skc) => [normText(skc.colorCode), skc]));
  const colors = [];
  const unmatchedColors = [];
  for (const erpColor of erpDimensionValues(erp, 'isColor')) {
    const skc = fpColors.get(normText(erpColor));
    if (!skc) {
      unmatchedColors.push(erpColor);
      continue;
    }
    colors.push({
      erpColor,
      supplierColor: skc.colorCode,
      supplierColorCn: skc.colorSpecificationName ?? null,
      hex: skc.hexVal ?? null,
      imageUrl: skc.mainImage ?? null,
    });
  }

  const season = parseJson(fpProduct.productPropertyJson, [])
    .find((p) => p.productPropertyName === '季节')?.productPropertyDetailName ?? null;

  return {
    row: {
      erp_product_id: erp.id,
      supplier_id: SUPPLIER_ID,
      style_code: erp.styleCode,
      source: SOURCE,
      source_product_id: fpProduct.id,
      source_product_name: fpProduct.productName,
      season,
      crafts,
      size_specs: sizeSpecs,
      colors,
    },
    unmatchedSizes,
    unmatchedColors,
  };
}

async function main() {
  const [erpProducts, fpProducts] = [await loadErpProducts(), await loadFpProducts()];
  const fpByNo = new Map(fpProducts.map((p) => [String(p.productNo).toUpperCase(), p]));
  console.log(`ERP 鑫飞扬产品 ${erpProducts.length} 个，FP 产品 ${fpProducts.length} 个`);

  const rows = [];
  for (const erp of erpProducts) {
    const fpProduct = fpByNo.get(String(erp.styleCode ?? '').toUpperCase());
    if (!fpProduct) {
      console.log(`  跳过 ${erp.styleCode}（${erp.itemCnName}）：FP 没有这个款`);
      continue;
    }
    const { row, unmatchedSizes, unmatchedColors } = buildRow(erp, fpProduct);
    rows.push(row);
    const notes = [
      unmatchedColors.length ? `颜色未对上 ${unmatchedColors.join('、')}` : '',
      unmatchedSizes.length ? `尺码未对上 ${unmatchedSizes.join('、')}` : '',
    ].filter(Boolean).join('；');
    console.log(
      `  ${row.style_code}: 工艺 ${row.crafts.map((c) => c.code).join('/')}，` +
      `印位 ${row.crafts[0]?.positions.length ?? 0}，尺码 ${row.size_specs.length}，颜色 ${row.colors.length}` +
      (notes ? `  ← ${notes}` : '')
    );
  }

  if (DRY) {
    console.log(`\n--dry：${rows.length} 行未写入`);
    return;
  }

  const client = new pg.Client({ connectionString: env('DATABASE_URL') });
  await client.connect();
  try {
    await client.query('BEGIN');
    for (const r of rows) {
      await client.query(
        `INSERT INTO cn_supplier_product_specs
           (erp_product_id, supplier_id, style_code, source, source_product_id, source_product_name,
            season, crafts, size_specs, colors, synced_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb, now())
         ON CONFLICT (erp_product_id) DO UPDATE SET
           supplier_id = EXCLUDED.supplier_id, style_code = EXCLUDED.style_code, source = EXCLUDED.source,
           source_product_id = EXCLUDED.source_product_id, source_product_name = EXCLUDED.source_product_name,
           season = EXCLUDED.season, crafts = EXCLUDED.crafts, size_specs = EXCLUDED.size_specs,
           colors = EXCLUDED.colors, synced_at = now()`,
        [
          r.erp_product_id, r.supplier_id, r.style_code, r.source, r.source_product_id, r.source_product_name,
          r.season, JSON.stringify(r.crafts), JSON.stringify(r.size_specs), JSON.stringify(r.colors),
        ]
      );
    }
    await client.query('COMMIT');
    console.log(`\n已写入 ${rows.length} 行`);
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
