import { prisma } from "../models/prisma.js";
import type { ExpenseCategory } from "@prisma/client";
import { EXPENSE_CATEGORY_LABELS, type BudgetAlert } from "@diary/shared";
import { getFiscalYear, todayInIndia } from "../utils/dates.js";

function getMonthRange(month: number, year: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, month - 1, 1)),
    end: new Date(Date.UTC(year, month, 1) - 1), // last moment of the month
  };
}

export async function getBudget(userId: string, month: number, year: number) {
  return prisma.budget.findUnique({
    where: { userId_month_year: { userId, month, year } },
    include: { items: { orderBy: { category: "asc" } } },
  });
}

export async function createBudget(
  userId: string,
  data: {
    month: number;
    year: number;
    items: Array<{ category: ExpenseCategory; budgetAmount: number }>;
    copyFromMonth?: number;
    copyFromYear?: number;
  }
) {
  let items = data.items;

  // Copy items from a previous month if requested and no items provided
  if (items.length === 0 && data.copyFromMonth && data.copyFromYear) {
    const prev = await prisma.budget.findUnique({
      where: {
        userId_month_year: {
          userId,
          month: data.copyFromMonth,
          year: data.copyFromYear,
        },
      },
      include: { items: true },
    });
    if (prev) {
      items = prev.items.map((i) => ({
        category: i.category,
        budgetAmount: Number(i.budgetAmount) / 100, // will be converted back below
      }));
    }
  }

  return prisma.budget.create({
    data: {
      userId,
      month: data.month,
      year: data.year,
      fiscalYear: getFiscalYear(data.month, data.year),
      items: {
        create: items.map((i) => ({
          category: i.category,
          budgetAmount: BigInt(Math.round(i.budgetAmount * 100)),
        })),
      },
    },
    include: { items: { orderBy: { category: "asc" } } },
  });
}

export async function updateBudget(
  id: string,
  userId: string,
  items: Array<{ category: ExpenseCategory; budgetAmount: number }>
) {
  // Single nested write: ownership is checked before any item is replaced
  return prisma.budget.update({
    where: { id, userId },
    data: {
      items: {
        deleteMany: {},
        create: items.map((i) => ({
          category: i.category,
          budgetAmount: BigInt(Math.round(i.budgetAmount * 100)),
        })),
      },
    },
    include: { items: { orderBy: { category: "asc" } } },
  });
}

export async function getBudgetVsActual(userId: string, month: number, year: number) {
  const { start, end } = getMonthRange(month, year);

  const [budget, expenses, incomes] = await Promise.all([
    prisma.budget.findUnique({
      where: { userId_month_year: { userId, month, year } },
      include: { items: true },
    }),
    prisma.expense.findMany({
      where: { userId, isActive: true, date: { gte: start, lte: end } },
    }),
    prisma.income.findMany({
      where: { userId, isActive: true, month, year },
    }),
  ]);

  // Build actual map: category → total paise
  const actualMap = new Map<ExpenseCategory, number>();
  for (const e of expenses) {
    const current = actualMap.get(e.category) ?? 0;
    actualMap.set(e.category, current + Number(e.amount));
  }

  // Collect all categories (union of budget + actual)
  const budgetMap = new Map<ExpenseCategory, number>();
  for (const item of budget?.items ?? []) {
    budgetMap.set(item.category, Number(item.budgetAmount));
  }
  const allCategories = new Set<ExpenseCategory>([
    ...budgetMap.keys(),
    ...actualMap.keys(),
  ]);

  const items = Array.from(allCategories).map((category) => {
    const budgeted = budgetMap.get(category) ?? 0;
    const actual = actualMap.get(category) ?? 0;
    const variance = budgeted - actual;
    let status: "under" | "warning" | "over";
    if (budgeted === 0) {
      status = actual > 0 ? "over" : "under";
    } else {
      const ratio = actual / budgeted;
      status = ratio > 1 ? "over" : ratio >= 0.8 ? "warning" : "under";
    }
    return {
      category,
      label: EXPENSE_CATEGORY_LABELS[category],
      budgeted,
      actual,
      variance,
      status,
    };
  });

  const totalBudget = items.reduce((s, i) => s + i.budgeted, 0);
  const totalActual = items.reduce((s, i) => s + i.actual, 0);
  const totalIncome = incomes.reduce((s, i) => s + Number(i.amount), 0);
  const savingsRate =
    totalIncome > 0
      ? Math.round(((totalIncome - totalActual) / totalIncome) * 100 * 100) / 100
      : 0;

  return { month, year, totalBudget, totalActual, items, savingsRate };
}

const EMERGENCY_FUND_TARGET_MONTHS = 6;

export async function getEmergencyFundStatus(userId: string) {
  // Last three complete months; the current month is still in progress
  const now = new Date();
  const thisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const windowStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 3, 1));

  const [accounts, expenses] = await Promise.all([
    prisma.bankAccount.findMany({ where: { userId, isActive: true, isEmergencyFund: true } }),
    prisma.expense.findMany({
      where: { userId, isActive: true, date: { gte: windowStart, lt: thisMonth } },
    }),
  ]);

  // Average over months that have data, so new users aren't told they spend a third as much
  const monthsWithData = new Set(expenses.map((e) => e.date.toISOString().slice(0, 7))).size;
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const avgMonthlyExpenses = monthsWithData > 0 ? Math.round(totalExpenses / monthsWithData) : 0;
  const emergencyFundBalance = accounts.reduce((s, a) => s + Number(a.balance), 0);

  return {
    emergencyFundBalance,
    avgMonthlyExpenses,
    monthsCovered:
      avgMonthlyExpenses > 0
        ? Math.round((emergencyFundBalance / avgMonthlyExpenses) * 10) / 10
        : 0,
    targetMonths: EMERGENCY_FUND_TARGET_MONTHS,
    gapAmount: Math.max(
      0,
      EMERGENCY_FUND_TARGET_MONTHS * avgMonthlyExpenses - emergencyFundBalance
    ),
  };
}

const ALERT_AT_PERCENT = 80;

/** This month's categories that have used most or all of their budget, worst first. */
export async function getBudgetAlerts(userId: string, today = todayInIndia()): Promise<BudgetAlert[]> {
  const month = today.getUTCMonth() + 1;
  const year = today.getUTCFullYear();
  const { items } = await getBudgetVsActual(userId, month, year);
  const daysLeft = new Date(Date.UTC(year, month, 0)).getUTCDate() - today.getUTCDate();
  return items
    .filter((i) => i.budgeted > 0)
    .map(({ category, label, budgeted, actual }): BudgetAlert => ({
      category,
      label,
      budgeted,
      actual,
      percent: Math.floor((actual / budgeted) * 100),
      level: actual > budgeted ? "over" : "near",
      daysLeft,
    }))
    .filter((a) => a.percent >= ALERT_AT_PERCENT)
    .sort((a, b) => b.percent - a.percent);
}
