import type { ReactNode } from "react";

export type TabDefinition<T extends string> = {
  key: T;
  label: string;
  description?: string;
  icon?: ReactNode;
  badge?: ReactNode;
};

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
}: {
  tabs: ReadonlyArray<TabDefinition<T>>;
  active: T;
  onChange: (key: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="border-b border-slate-200">
      <div role="tablist" aria-label={ariaLabel} className="flex flex-wrap gap-1">
        {tabs.map((tab) => {
          const selected = tab.key === active;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChange(tab.key)}
              title={tab.description}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm font-semibold transition ${
                selected
                  ? "border-clinical-600 text-clinical-800"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.badge}
            </button>
          );
        })}
      </div>
    </div>
  );
}
