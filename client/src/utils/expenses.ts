import { EXPENSE_CATEGORY_LABELS, type ExpenseCategory, type ExpenseMonthTotal } from "@diary/shared";

export const EXPENSE_CATEGORIES = Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[];

export interface CategorySpend {
  category: ExpenseCategory;
  amount: number; // paise
  percent: number;
  /** Paise more (or less) than the comparison month */
  change: number;
}

/** Categories with spending, highest first. */
export function rankCategories(current: ExpenseMonthTotal, previous: ExpenseMonthTotal): CategorySpend[] {
  return EXPENSE_CATEGORIES.map((category) => {
    const amount = current.byCategory[category] ?? 0;
    return {
      category,
      amount,
      percent: current.totalPaise > 0 ? (amount / current.totalPaise) * 100 : 0,
      change: amount - (previous.byCategory[category] ?? 0),
    };
  })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);
}
