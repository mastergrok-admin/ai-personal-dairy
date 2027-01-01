import { AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";
import type { BudgetAlert } from "@diary/shared";
import { useApiData } from "@/hooks/useApiData";
import { cn } from "@/lib/utils";
import { describeAlert } from "@/utils/budget";

/** Categories close to or over this month's budget. Shows nothing when all is well. */
export function BudgetAlerts() {
  const { data } = useApiData<BudgetAlert[]>("/budget/alerts");
  if (!data?.length) return null;
  return (
    <ul aria-label="Budget alerts" className="space-y-2">
      {data.map((alert) => (
        <li key={alert.category}>
          <Link
            to="/budget"
            className={cn(
              "flex items-center gap-3 rounded-xl border px-4 py-3 text-sm",
              alert.level === "over"
                ? "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-100"
                : "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100",
            )}
          >
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            {describeAlert(alert)}
          </Link>
        </li>
      ))}
    </ul>
  );
}
