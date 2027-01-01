import type { MoneyPicture } from "@diary/shared";
import { prisma } from "../models/prisma.js";
import { todayInIndia } from "../utils/dates.js";
import { getUpcomingEvents } from "./calendar.js";
import { listGoals } from "./goals.js";

const MONTHS = 3;

/** What "can I afford it?" needs to know. Averages use complete months only. */
export async function getMoneyPicture(userId: string, today = todayInIndia()): Promise<MoneyPicture> {
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  const thisMonth = new Date(Date.UTC(year, month, 1));
  const periods = Array.from({ length: MONTHS }, (_, i) => new Date(Date.UTC(year, month - 1 - i, 1)));

  const [incomes, expenses, loans, accounts, goals, upcoming] = await Promise.all([
    prisma.income.findMany({
      where: {
        userId,
        isActive: true,
        OR: periods.map((p) => ({ month: p.getUTCMonth() + 1, year: p.getUTCFullYear() })),
      },
    }),
    prisma.expense.findMany({
      where: { userId, isActive: true, date: { gte: periods[MONTHS - 1], lt: thisMonth } },
    }),
    prisma.loan.findMany({ where: { userId, isActive: true, outstandingAmount: { gt: 0 } } }),
    prisma.bankAccount.findMany({ where: { userId, isActive: true, isEmergencyFund: false } }),
    listGoals(userId),
    getUpcomingEvents(userId, today, 30),
  ]);

  const sum = (rows: Array<{ amount: bigint }>) => rows.reduce((s, r) => s + Number(r.amount), 0);
  const incomeMonths = new Set(incomes.map((i) => `${i.year}-${i.month}`)).size;
  const expenseMonths = new Set(expenses.map((e) => e.date.toISOString().slice(0, 7))).size;
  return {
    monthlyIncome: Math.round(sum(incomes) / Math.max(1, incomeMonths)),
    monthlyExpenses: Math.round(sum(expenses) / Math.max(1, expenseMonths)),
    monthlyEmis: loans.reduce((s, l) => s + Number(l.emiAmount), 0),
    monthlyGoals: goals.filter((g) => !g.isAchieved).reduce((s, g) => s + Math.max(0, g.requiredMonthlySaving), 0),
    cash: accounts.reduce((s, a) => s + Number(a.balance), 0),
    upcoming: upcoming.filter((e) => e.direction === "out").reduce((s, e) => s + (e.amount ?? 0), 0),
    monthsOfData: Math.min(incomeMonths, expenseMonths),
  };
}
