import type { DescriptionBlock } from '@/lib/types/product-content';

/** 渲染一个内容字段的纯文本块（标题 / 段落 / 列表 / 表格）。 */
export default function ProductDescription({ blocks }: { blocks: DescriptionBlock[] }) {
  if (blocks.length === 0) return null;
  return (
    <div className="text-sm text-gray-700 space-y-3">
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          return <h3 key={index} className="font-semibold text-gray-800 pt-1">{block.text}</h3>;
        }
        if (block.type === 'list') {
          return (
            <ul key={index} className="list-disc pl-5 space-y-1">
              {block.items.map((item, i) => <li key={i}>{item}</li>)}
            </ul>
          );
        }
        if (block.type === 'table') {
          return (
            <table key={index} className="w-full">
              <tbody>
                {block.rows.map((row, r) => (
                  <tr key={r} className="border-b border-border last:border-0">
                    {row.map((cell, c) => (
                      <td key={c} className={`py-1.5 pr-4 ${c === 0 ? 'text-gray-500 w-1/3' : 'text-gray-800'}`}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        }
        return <p key={index}>{block.text}</p>;
      })}
    </div>
  );
}
