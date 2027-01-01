import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";

export interface Column {
  label: string; // full name, for the tooltip and screen readers
  tick?: string; // short axis label
  value: number; // paise
  muted?: boolean;
}

/** Simple column chart; every value is also available as a tooltip and to screen readers. */
export function ColumnChart({ title, columns }: { title: string; columns: Column[] }) {
  const max = Math.max(...columns.map((c) => c.value), 1);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">Highest {formatINR(max === 1 ? 0 : max)}</span>
      </div>
      <ul className="mt-3 flex items-end gap-0.5 sm:gap-1">
        {columns.map((c) => (
          <li key={c.label} className="group min-w-0 flex-1" title={`${c.label}: ${formatINR(c.value)}`}>
            <span className="sr-only">{`${c.label}: ${formatINR(c.value)}`}</span>
            <div aria-hidden="true" className="flex h-24 items-end justify-center border-b border-slate-300 dark:border-slate-600">
              <div
                className={cn(
                  "w-full max-w-8 rounded-t group-hover:opacity-80",
                  c.muted ? "bg-slate-300 dark:bg-slate-600" : "bg-[#257de0] dark:bg-[#338ced]",
                )}
                style={{ height: c.value > 0 ? `max(2px, ${(c.value / max) * 100}%)` : 0 }}
              />
            </div>
            <span aria-hidden="true" className="mt-1 block h-4 whitespace-nowrap text-center text-xs text-slate-500 dark:text-slate-400">
              {c.tick}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
