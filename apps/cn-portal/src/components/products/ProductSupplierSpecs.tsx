import type { SupplierSpecsView } from '@/lib/types/supplier-specs';
import { cmToInches } from '@/lib/products/supplier-specs';
import { t } from '@/lib/i18n';

function Dash() {
  return <span className="text-gray-300">—</span>;
}

function areaSize(widthCm: number | null, heightCm: number | null) {
  if (widthCm == null || heightCm == null) return <Dash />;
  return (
    <>
      {widthCm} × {heightCm} cm
      <span className="text-gray-400"> （{cmToInches(widthCm)} × {cmToInches(heightCm)} in）</span>
    </>
  );
}

const TH = 'px-4 py-2.5 font-medium whitespace-nowrap';
const TD = 'px-4 py-2.5 text-gray-800';

/** 供应商规格补充：工艺、季节、可印区域、包装尺寸。没有同步数据的产品不渲染。颜色在页面顶部的颜色选项里。 */
export default function ProductSupplierSpecs({ specs }: { specs: SupplierSpecsView | null }) {
  if (!specs) return null;
  const { season, crafts, printAreas, sizeSpecs } = specs;
  if (!season && !crafts.length && !printAreas.length && !sizeSpecs.length) return null;

  return (
    <div>

      {(crafts.length > 0 || season) && (
        <dl className="flex flex-wrap gap-x-8 gap-y-1 text-sm mb-4">
          {crafts.length > 0 && (
            <div>
              <dt className="inline text-gray-500">{t('specs.crafts')}：</dt>
              <dd className="inline text-gray-800">{crafts.join(' / ')}</dd>
            </div>
          )}
          {season && (
            <div>
              <dt className="inline text-gray-500">{t('specs.season')}：</dt>
              <dd className="inline text-gray-800">{season}</dd>
            </div>
          )}
        </dl>
      )}

      <div className="space-y-4">
        {printAreas.length > 0 && (
          <div>
            <p className="text-xs text-gray-500 mb-1.5">{t('specs.printAreas')}</p>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-gray-500">
                    <th className={TH}>{t('specs.position')}</th>
                    <th className={TH}>{t('specs.printableSize')}</th>
                    <th className={TH}>{t('specs.crafts')}</th>
                  </tr>
                </thead>
                <tbody>
                  {printAreas.map((row, index) => (
                    <tr key={index} className="border-b border-border last:border-0">
                      <td className={TD}>{row.position}</td>
                      <td className={`${TD} whitespace-nowrap`}>{areaSize(row.widthCm, row.heightCm)}</td>
                      <td className={TD}>{row.crafts.join(' / ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {sizeSpecs.length > 0 && (
          <div>
            <p className="text-xs text-gray-500 mb-1.5">{t('specs.packaging')}</p>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-gray-500">
                    <th className={TH}>{t('priceTable.size')}</th>
                    <th className={TH}>{t('specs.packageSize')}</th>
                    <th className={TH}>{t('specs.weight')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sizeSpecs.map((row) => (
                    <tr key={row.size} className="border-b border-border last:border-0">
                      <td className={TD}>{row.size}</td>
                      <td className={`${TD} whitespace-nowrap`}>
                        {row.lengthCm != null && row.widthCm != null && row.heightCm != null
                          ? `${row.lengthCm} × ${row.widthCm} × ${row.heightCm} cm`
                          : <Dash />}
                      </td>
                      <td className={`${TD} whitespace-nowrap`}>
                        {row.weightG != null ? `${row.weightG} g` : <Dash />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
