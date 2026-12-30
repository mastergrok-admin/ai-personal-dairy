import type { NetWorthResponse } from "@diary/shared";
import { cardCls } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";

// Fixed colour per asset class (validated for colour-blind separation in both themes)
const CLASSES: Array<{ key: keyof NetWorthResponse["assets"]; label: string; color: string }> = [
  { key: "bankAndFD", label: "Bank + FD", color: "bg-[#257de0] dark:bg-[#338ced]" },
  { key: "investments", label: "Investments", color: "bg-[#f47230] dark:bg-[#e76624]" },
  { key: "gold", label: "Gold", color: "bg-[#f2a600] dark:bg-[#d28e05]" },
  { key: "properties", label: "Properties", color: "bg-[#00b894] dark:bg-[#00a888]" },
  { key: "lentToOthers", label: "Lent to others", color: "bg-[#ee7fac] dark:bg-[#e24d8b]" },
];

/** Share of each asset class. Amounts are in paise. */
export function AssetAllocation({ assets }: { assets: NetWorthResponse["assets"] }) {
  const total = CLASSES.reduce((s, c) => s + assets[c.key], 0);
  if (total <= 0) return null;
  const held = CLASSES.filter((c) => assets[c.key] > 0).map((c) => ({
    ...c,
    value: assets[c.key],
    percent: (assets[c.key] / total) * 100,
  }));

  return (
    <section className={cn(cardCls, "p-5")}>
      <h2 className="text-base font-semibold text-slate-800 dark:text-white">Where your assets are</h2>
      <div className="mt-4 flex h-4 gap-0.5 overflow-hidden rounded" aria-hidden="true">
        {held.map((c) => (
          <div
            key={c.key}
            className={cn("min-w-[4px] transition-opacity hover:opacity-80", c.color)}
            style={{ width: `${c.percent}%` }}
            title={`${c.label}: ${formatINR(c.value)} (${c.percent.toFixed(1)}%)`}
          />
        ))}
      </div>
      <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
        {held.map((c) => (
          <li key={c.key} className="flex items-center gap-2 text-sm">
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", c.color)} />
            <span className="text-slate-600 dark:text-slate-300">{c.label}</span>
            <span className="ml-auto font-medium text-slate-900 dark:text-white">
              {formatINR(c.value)}
            </span>
            <span className="w-12 text-right tabular-nums text-slate-500 dark:text-slate-400">
              {c.percent.toFixed(0)}%
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
