import toast from "react-hot-toast";
import type { BudgetAlert, ExpenseCategory } from "@diary/shared";
import { apiResult } from "@/services/api";
import { formatINR } from "@/utils/format";

export function describeAlert({ label, level, percent, budgeted, actual, daysLeft }: BudgetAlert): string {
  const time = daysLeft === 0 ? "on the last day of the month" : `with ${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`;
  return level === "over"
    ? `${label} is ${formatINR(actual - budgeted)} over budget, ${time}`
    : `You've used ${percent}% of your ${label} budget, ${time}`;
}

/** After adding an expense: speak up if its category is close to or over budget. */
export async function warnAboutBudget(category: ExpenseCategory): Promise<void> {
  const res = await apiResult<BudgetAlert[]>("/budget/alerts", { silent: true });
  const alert = res.success && res.data.find((a) => a.category === category);
  if (alert) toast(describeAlert(alert), { icon: "⚠️", duration: 6000 });
}
