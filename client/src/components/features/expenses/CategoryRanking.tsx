import { EXPENSE_CATEGORY_LABELS, type ExpenseCategory } from "@diary/shared";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";
import type { CategorySpend } from "@/utils/expenses";

interface CategoryRankingProps {
  ranking: CategorySpend[];
  selected: ExpenseCategory | null;
  onSelect: (category: ExpenseCategory | null) => void;
  comparedTo: string;
}

/** Where the money went, highest first. Choosing a category filters the page. */
export function CategoryRanking({ ranking, selected, onSelect, comparedTo }: CategoryRankingProps) {
  const highest = ranking[0]?.amount ?? 1;
  return (
    <ol className="space-y-1">
      {ranking.map(({ category, amount, percent, change }) => {
        const isSelected = selected === category;
        return (
          <li key={category}>
            <button
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(isSelected ? null : category)}
              className={cn(
                "w-full rounded-lg px-3 py-2 text-left transition-opacity hover:bg-slate-50 dark:hover:bg-white/5",
                isSelected && "bg-blue-50 dark:bg-white/10",
                selected && !isSelected && "opacity-60",
              )}
            >
              <span className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-slate-900 dark:text-white">
                  {EXPENSE_CATEGORY_LABELS[category]}
                </span>
                <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{formatINR(amount)}</span>
                <span className="w-9 text-right tabular-nums text-slate-500 dark:text-slate-400">{Math.round(percent)}%</span>
              </span>
              <span aria-hidden="true" className="mt-1.5 block h-2 rounded bg-slate-100 dark:bg-slate-700">
                <span className="block h-full rounded bg-[#257de0] dark:bg-[#338ced]" style={{ width: `max(4px, ${(amount / highest) * 100}%)` }} />
              </span>
              {change !== 0 && (
                <span className={cn("mt-1 block text-xs", change > 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400")}>
                  {change > 0 ? "▲" : "▼"} {formatINR(Math.abs(change))} {change > 0 ? "more" : "less"} than {comparedTo}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
