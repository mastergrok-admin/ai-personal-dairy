import type { ExpenseMonthTotal, ExpenseSummaryResponse } from "@diary/shared";
import { prisma } from "../models/prisma.js";
import { assertFamilyMember } from "../utils/ownership.js";

const expenseInclude = {
  familyMember: { select: { name: true, relationship: true } },
  addedBy: { select: { id: true, name: true } },
} as const;

/** First instant of a month. `month` is 1-12 and may overflow into other years. */
function monthStart(year: number, month: number): Date {
  return new Date(Date.UTC(year, month - 1, 1));
}

export async function listExpenses(
  userId: string,
  month?: number,
  year?: number,
  category?: string
) {
  const start = month && year ? monthStart(year, month) : undefined;
  const end = month && year ? monthStart(year, month + 1) : undefined;
  return prisma.expense.findMany({
    where: {
      userId,
      isActive: true,
      ...(start && end && { date: { gte: start, lt: end } }),
      ...(category && { category: category as any }),
    },
    include: expenseInclude,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
}

const TREND_MONTHS = 6;

/**
 * Totals for a month with comparisons. Pass `throughDay` for a month still in
 * progress, so it is compared with the same days of the previous month.
 */
export async function getExpenseSummary(
  userId: string,
  month: number,
  year: number,
  throughDay?: number,
): Promise<ExpenseSummaryResponse> {
  const expenses = await prisma.expense.findMany({
    where: {
      userId,
      isActive: true,
      date: { gte: monthStart(year, month - TREND_MONTHS + 1), lt: monthStart(year, month + 1) },
    },
    select: { category: true, amount: true, date: true },
  });

  const totals = (monthsAgo: number, lastDay = 31): ExpenseMonthTotal => {
    const start = monthStart(year, month - monthsAgo);
    const result: ExpenseMonthTotal = {
      month: start.getUTCMonth() + 1,
      year: start.getUTCFullYear(),
      totalPaise: 0,
      byCategory: {},
    };
    for (const e of expenses) {
      if (
        e.date.getUTCFullYear() !== result.year ||
        e.date.getUTCMonth() + 1 !== result.month ||
        e.date.getUTCDate() > lastDay
      ) continue;
      const amount = Number(e.amount);
      result.totalPaise += amount;
      result.byCategory[e.category] = (result.byCategory[e.category] ?? 0) + amount;
    }
    return result;
  };

  const thisMonth = monthStart(year, month);
  const daily = Array<number>(new Date(Date.UTC(year, month, 0)).getUTCDate()).fill(0);
  for (const e of expenses) {
    if (e.date >= thisMonth) daily[e.date.getUTCDate() - 1] += Number(e.amount);
  }

  return {
    ...totals(0),
    daily,
    previous: totals(1, throughDay),
    trend: Array.from({ length: TREND_MONTHS }, (_, i) => totals(TREND_MONTHS - 1 - i)),
  };
}

export async function createExpense(
  userId: string,
  data: {
    familyMemberId: string;
    category: string;
    amount: number;       // rupees
    date: string;
    description?: string;
  },
  addedById = userId,
) {
  await assertFamilyMember(userId, data.familyMemberId);
  return prisma.expense.create({
    data: {
      userId,
      familyMemberId: data.familyMemberId,
      category: data.category as any,
      amount: BigInt(Math.round(data.amount * 100)),
      date: new Date(data.date),
      description: data.description ?? null,
      addedById,
    },
    include: expenseInclude,
  });
}

export async function updateExpense(
  id: string,
  userId: string,
  data: { category?: string; amount?: number; date?: string; description?: string }
) {
  return prisma.expense.update({
    where: { id, userId },
    data: {
      ...(data.category && { category: data.category as any }),
      ...(data.amount !== undefined && { amount: BigInt(Math.round(data.amount * 100)) }),
      ...(data.date && { date: new Date(data.date) }),
      ...(data.description !== undefined && { description: data.description }),
    },
    include: expenseInclude,
  });
}

export async function deleteExpense(id: string, userId: string) {
  return prisma.expense.update({
    where: { id, userId },
    data: { isActive: false },
  });
}
