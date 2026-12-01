// 产品内容分字段（表 cn_product_content，migration 041）。

/** 内容块：纯文本，不含 HTML */
export type DescriptionBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; rows: string[][] };

/** 详情页各 tab 对应的独立字段 */
export interface ProductContent {
  /** 概述 */
  overview: DescriptionBlock[];
  /** 卖点 Features */
  features: DescriptionBlock[];
  /** 规格 Specs */
  specs: DescriptionBlock[];
  /** 尺码 Size & Fit */
  sizeFit: DescriptionBlock[];
  /** 印制指南 Print Guide */
  printGuide: DescriptionBlock[];
  /** 洗护 Use & Care */
  care: DescriptionBlock[];
  /** 常见问题 FAQ */
  faq: DescriptionBlock[];
}

export type ProductContentField = keyof ProductContent;
