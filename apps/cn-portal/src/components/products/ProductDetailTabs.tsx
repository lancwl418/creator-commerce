'use client';

import { useId, useState, type ReactNode } from 'react';

export interface ProductDetailTab {
  key: string;
  label: string;
  content: ReactNode;
}

/** 详情页下半部分的 tab：一次只显示一个字段的内容。只有一个 tab 时不出 tab 条。 */
export default function ProductDetailTabs({ tabs }: { tabs: ProductDetailTab[] }) {
  const [activeKey, setActiveKey] = useState(tabs[0]?.key);
  const id = useId();
  if (tabs.length === 0) return null;
  const active = tabs.find((tab) => tab.key === activeKey) ?? tabs[0];

  return (
    <section className="mt-8 rounded-xl border border-border bg-white">
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-border px-3">
        {tabs.map((tab) => {
          const selected = tab.key === active.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`${id}-tab-${tab.key}`}
              aria-selected={selected}
              aria-controls={`${id}-panel-${tab.key}`}
              onClick={() => setActiveKey(tab.key)}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-3 text-sm transition-colors ${
                selected
                  ? 'border-gray-900 font-semibold text-gray-900'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel-${active.key}`} aria-labelledby={`${id}-tab-${active.key}`} className="px-5 py-5">
        {active.content}
      </div>
    </section>
  );
}
