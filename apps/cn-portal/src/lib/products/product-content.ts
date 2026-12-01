import type { DescriptionBlock, ProductContent, ProductContentField } from '../types/product-content';

// 本文件不能有运行时 import：scripts/sync-product-content.mjs 用 Node 直接加载它（类型会被剥掉）。

const ENTITIES: Record<string, string> = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ',
  '&mdash;': '—', '&ndash;': '–', '&rsquo;': '’', '&lsquo;': '‘', '&rdquo;': '”', '&ldquo;': '“',
};

function toText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|mdash|ndash|rsquo|lsquo|rdquo|ldquo|#39);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/\s+/g, ' ')
    .trim();
}

function innerAll(html: string, tag: string): string[] {
  const pattern = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi');
  return [...html.matchAll(pattern)].map((match) => match[1]);
}

/**
 * 把 ERP 的产品描述（HTML）拆成纯文本块：标题、段落、列表、表格。
 * 页面按块渲染，不把 ERP 的 HTML 直接插进页面；不认识的标签只保留文字。
 */
export function parseDescription(html: string | null | undefined): DescriptionBlock[] {
  if (!html?.trim()) return [];
  const blocks: DescriptionBlock[] = [];
  const pattern = /<(h[1-6]|p|ul|ol|table)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let cursor = 0;

  const pushLoose = (fragment: string) => {
    const text = toText(fragment);
    if (text) blocks.push({ type: 'paragraph', text });
  };

  for (const match of html.matchAll(pattern)) {
    pushLoose(html.slice(cursor, match.index));
    cursor = (match.index ?? 0) + match[0].length;
    const tag = match[1].toLowerCase();
    const inner = match[2];

    if (tag === 'ul' || tag === 'ol') {
      const items = innerAll(inner, 'li').map(toText).filter(Boolean);
      if (items.length) blocks.push({ type: 'list', items });
    } else if (tag === 'table') {
      const rows = innerAll(inner, 'tr')
        .map((row) => [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((cell) => toText(cell[1])))
        .filter((cells) => cells.some(Boolean));
      if (rows.length) blocks.push({ type: 'table', rows });
    } else {
      const text = toText(inner);
      if (text) blocks.push({ type: tag === 'p' ? 'paragraph' : 'heading', text });
    }
  }
  pushLoose(html.slice(cursor));
  return blocks;
}

/** 小标题 → 字段。认不出的小节连同标题留在概述里。 */
const SECTION_FIELDS: [RegExp, ProductContentField][] = [
  [/^features?$/i, 'features'],
  [/^spec(ification)?s?$/i, 'specs'],
  [/^size\b/i, 'sizeFit'],
  [/^print guide/i, 'printGuide'],
  [/care$/i, 'care'],
  [/^faqs?$/i, 'faq'],
];

export function emptyProductContent(): ProductContent {
  return { overview: [], features: [], specs: [], sizeFit: [], printGuide: [], care: [], faq: [] };
}

/**
 * 把 ERP 的整段描述按小标题拆成独立字段：概述、卖点、规格、尺码、印制指南、洗护、常见问题。
 * 第一个小标题之前的内容是概述；没有小标题的描述整段都是概述。
 */
export function splitDescription(html: string | null | undefined): ProductContent {
  const content = emptyProductContent();
  let field: ProductContentField = 'overview';
  for (const block of parseDescription(html)) {
    if (block.type === 'heading') {
      const match = SECTION_FIELDS.find(([pattern]) => pattern.test(block.text));
      field = match ? match[1] : 'overview';
      // 认得的小节标题就是 tab 名，不重复放进内容；认不出的保留标题。
      if (!match) content.overview.push(block);
      continue;
    }
    content[field].push(block);
  }
  return content;
}

export function isEmptyProductContent(content: ProductContent): boolean {
  return Object.values(content).every((blocks) => blocks.length === 0);
}
