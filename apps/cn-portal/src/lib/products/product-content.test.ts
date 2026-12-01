import { describe, expect, it } from 'vitest';
import { isEmptyProductContent, parseDescription, splitDescription } from './product-content';

describe('产品描述解析', () => {
  it('拆成标题、段落、列表、表格', () => {
    const html =
      '<p><strong>Tee.</strong> A blank.</p><h3>Features</h3><ul><li>100% cotton</li><li>180g</li></ul>' +
      '<h3>Specs</h3><table><tr><td><strong>Style Code</strong></td><td>DG505</td></tr></table>';
    expect(parseDescription(html)).toEqual([
      { type: 'paragraph', text: 'Tee. A blank.' },
      { type: 'heading', text: 'Features' },
      { type: 'list', items: ['100% cotton', '180g'] },
      { type: 'heading', text: 'Specs' },
      { type: 'table', rows: [['Style Code', 'DG505']] },
    ]);
  });

  it('只保留文字，脚本和属性不会带进来', () => {
    const blocks = parseDescription('<p onclick="x()">Hi <script>alert(1)</script>&amp; bye</p>');
    expect(blocks).toEqual([{ type: 'paragraph', text: 'Hi alert(1)& bye' }]);
  });

  it('没有标签的纯文本当作一段；空描述返回空', () => {
    expect(parseDescription('Plain text')).toEqual([{ type: 'paragraph', text: 'Plain text' }]);
    expect(parseDescription('  ')).toEqual([]);
    expect(parseDescription(null)).toEqual([]);
  });
});

describe('描述拆成独立字段', () => {
  const html =
    '<p>Intro.</p><h3>Features</h3><ul><li>Cotton</li></ul><h3>Specs</h3><table><tr><td>Style</td><td>DG505</td></tr></table>' +
    '<h3>Size &amp; Fit</h3><p>Usual size.</p><h3>Print Guide (DTF)</h3><p>Press.</p>' +
    '<h3>Use &amp; Care</h3><p>Wash cold.</p><h3>FAQ</h3><p><strong>Min?</strong> No.</p>';

  it('按小标题分到各字段，标题本身不进内容', () => {
    expect(splitDescription(html)).toEqual({
      overview: [{ type: 'paragraph', text: 'Intro.' }],
      features: [{ type: 'list', items: ['Cotton'] }],
      specs: [{ type: 'table', rows: [['Style', 'DG505']] }],
      sizeFit: [{ type: 'paragraph', text: 'Usual size.' }],
      printGuide: [{ type: 'paragraph', text: 'Press.' }],
      care: [{ type: 'paragraph', text: 'Wash cold.' }],
      faq: [{ type: 'paragraph', text: 'Min? No.' }],
    });
  });

  it('没有小标题的描述整段是概述', () => {
    const content = splitDescription('<p>Soft &mdash; durable.</p>');
    expect(content.overview).toEqual([{ type: 'paragraph', text: 'Soft — durable.' }]);
    expect(content.features).toEqual([]);
  });

  it('认不出的小节连同标题留在概述', () => {
    expect(splitDescription('<h3>Story</h3><p>Made well.</p>').overview).toEqual([
      { type: 'heading', text: 'Story' },
      { type: 'paragraph', text: 'Made well.' },
    ]);
  });

  it('空描述是空内容', () => {
    expect(isEmptyProductContent(splitDescription(null))).toBe(true);
    expect(isEmptyProductContent(splitDescription('<p>x</p>'))).toBe(false);
  });
});
