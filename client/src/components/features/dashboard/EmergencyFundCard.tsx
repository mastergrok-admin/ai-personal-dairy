import { Link } from "react-router-dom";
import type { EmergencyFundResponse } from "@diary/shared";
import { useApiData } from "@/hooks/useApiData";
import { cardCls } from "@/components/ui/styles";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";

export function EmergencyFundCard() {
  const { data } = useApiData<EmergencyFundResponse>("/budget/emergency-fund");
  if (!data) return null;

  const { monthsCovered, targetMonths, emergencyFundBalance, avgMonthlyExpenses, gapAmount } = data;
  const percent = Math.min(100, (monthsCovered / targetMonths) * 100);

  let message;
  if (avgMonthlyExpenses === 0) {
    message = "Log a full month of expenses to see how long your savings would last.";
  } else if (emergencyFundBalance === 0) {
    message = (
      <>
        Edit a{" "}
        <Link to="/bank-accounts" className="font-medium text-blue-600 underline dark:text-ocean-accent">
          bank account
        </Link>{" "}
        and tick “emergency fund” to track it here.
      </>
    );
  } else if (gapAmount === 0) {
    message = `You're covered. Your target is ${targetMonths} months.`;
  } else {
    message = `${formatINR(gapAmount)} more reaches your ${targetMonths}-month target.`;
  }

  return (
    <section className={cn(cardCls, "p-5")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold text-slate-900 dark:text-white">Emergency fund</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {formatINR(emergencyFundBalance)} saved · {formatINR(avgMonthlyExpenses)} spent per month
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Months of expenses covered"
        aria-valuenow={monthsCovered}
        aria-valuemin={0}
        aria-valuemax={targetMonths}
        className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
      >
        <div className="h-full rounded-full bg-blue-600 dark:bg-ocean-accent" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
        <span className="font-semibold">{monthsCovered} months covered.</span> {message}
      </p>
    </section>
  );
}
