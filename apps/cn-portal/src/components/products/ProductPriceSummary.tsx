import type { PriceTableView } from '@/lib/types/catalog';
import { t } from '@/lib/i18n';
import ProductPrice from './ProductPrice';

function facesLabel(faces: number): string {
  if (faces === 1) return t('priceTable.singleSided');
  if (faces === 2) return t('priceTable.doubleSided');
  return t('priceTable.sides', 'zh', { n: faces });
}

/**
 * 一个定价方案的价格：一行一个价格项（空白件、各工艺 × 面数的印花价），
 * 一列一个「尺码档 × 色档」。只有一档时不出表头，就是两列的清单。
 */
function PriceSummaryTable({ table }: { table: PriceTableView }) {
  const multipleTiers = table.rows.length > 1;
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-white">
      <table className="w-full text-sm">
        {multipleTiers && (
          <thead>
            <tr className="border-b border-border text-left text-xs text-gray-500 align-top">
              <th className="px-4 py-2.5 font-medium" />
              {table.rows.map((row) => (
                <th key={`${row.sizes}:${row.colors}`} className="px-4 py-2.5 font-medium">
                  <span className="block text-gray-700">{row.sizes}</span>
                  <span className="block font-normal">{row.colors ?? t('priceTable.allColors')}</span>
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {table.showBlankPrice && (
            <tr className="border-b border-border last:border-0">
              <td className="px-4 py-2 text-gray-500">{t('priceTable.blank')}</td>
              {table.rows.map((row, index) => (
                <td key={index} className="px-4 py-2 font-semibold text-gray-900 whitespace-nowrap">
                  <ProductPrice min={row.blankPrice} />
                </td>
              ))}
            </tr>
          )}
          {table.columns.map((column, columnIndex) => (
            <tr key={`${column.craftName}:${column.faces}`} className="border-b border-border last:border-0">
              <td className="px-4 py-2 text-gray-500 whitespace-nowrap">
                {column.craftName} · {facesLabel(column.faces)}
              </td>
              {table.rows.map((row, index) => {
                const price = row.printPrices[columnIndex];
                return (
                  <td key={index} className="px-4 py-2 text-gray-800 whitespace-nowrap">
                    {price == null ? <span className="text-gray-300">—</span> : <>{table.showBlankPrice && '+ '}<ProductPrice min={price} /></>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 详情页唯一的报价位置：标题区下方的价格明细（取代原来的单个起价 + 页面下方的明细表）。 */
export default function ProductPriceSummary({ tables }: { tables: PriceTableView[] }) {
  if (tables.length === 0) {
    return <p className="mt-4 text-sm text-gray-500">{t('price.unavailable')}</p>;
  }
  const hasPrintAddOn = tables.some((table) => table.showBlankPrice && table.columns.length > 0);
  return (
    <div className="mt-5">
      <h2 className="text-sm font-semibold text-gray-800 mb-2">{t('priceTable.title')}</h2>
      <div className="space-y-3">
        {tables.map((table, index) => (
          <div key={index}>
            {tables.length > 1 && (
              <p className="text-xs text-gray-500 mb-1.5">{t('priceTable.option', 'zh', { n: index + 1 })}</p>
            )}
            <PriceSummaryTable table={table} />
          </div>
        ))}
      </div>
      {hasPrintAddOn && <p className="mt-1.5 text-[11px] text-gray-400">{t('priceTable.printAddOn')}</p>}
    </div>
  );
}
