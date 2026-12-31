import { toFiscalYear } from "@diary/shared";
import type { ExpenseCategory, IncomeSource } from "@prisma/client";
import { prisma } from "../models/prisma.js";
import { toPaise } from "../utils/money.js";
import { assertFamilyMember } from "../utils/ownership.js";

interface ImportData {
  familyMemberId: string;
  expenses: { date: string; description: string; amount: number; category: ExpenseCategory }[];
  income: { date: string; amount: number; source: IncomeSource }[];
}

/**
 * Saves the reviewed rows of a bank statement. Safe to repeat: expenses already recorded
 * for the member are skipped, and a month's income is never overwritten.
 */
export async function importStatement(userId: string, data: ImportData) {
  const { familyMemberId } = data;
  await assertFamilyMember(userId, familyMemberId);

  const expenses = data.expenses.map((e) => ({
    userId,
    familyMemberId,
    category: e.category,
    amount: toPaise(e.amount),
    date: new Date(e.date),
    description: e.description,
  }));

  // Income is stored once per source and month, so the statement's credits are added up
  const incomeTotals = new Map<string, { source: IncomeSource; month: number; year: number; amount: bigint }>();
  for (const credit of data.income) {
    const [year, month] = credit.date.split("-").map(Number);
    const key = `${credit.source}|${year}|${month}`;
    const total = incomeTotals.get(key) ?? { source: credit.source, month, year, amount: 0n };
    total.amount += toPaise(credit.amount);
    incomeTotals.set(key, total);
  }

  return prisma.$transaction(
    async (tx) => {
      // Two imports at once would both miss each other's rows
      await tx.$executeRaw`SELECT 1 FROM "User" WHERE id = ${userId} FOR UPDATE`;

      const keyOf = (e: { date: Date; amount: bigint; description: string | null }) =>
        `${e.date.toISOString().slice(0, 10)}|${e.amount}|${e.description ?? ""}`;
      const recorded = new Map<string, number>();
      if (expenses.length > 0) {
        const times = expenses.map((e) => e.date.getTime());
        const existing = await tx.expense.findMany({
          where: {
            userId,
            familyMemberId,
            isActive: true,
            date: { gte: new Date(Math.min(...times)), lte: new Date(Math.max(...times)) },
          },
          select: { date: true, amount: true, description: true },
        });
        for (const e of existing) recorded.set(keyOf(e), (recorded.get(keyOf(e)) ?? 0) + 1);
      }
      // Counted, not just matched: two identical fares on one day are both real
      const fresh = expenses.filter((e) => {
        const left = recorded.get(keyOf(e)) ?? 0;
        if (left > 0) recorded.set(keyOf(e), left - 1);
        return left === 0;
      });
      if (fresh.length > 0) await tx.expense.createMany({ data: fresh });

      let incomeCreated = 0;
      const incomeSkipped: { source: IncomeSource; month: number; year: number }[] = [];
      for (const { source, month, year, amount } of incomeTotals.values()) {
        const where = { userId_familyMemberId_source_month_year: { userId, familyMemberId, source, month, year } };
        const existing = await tx.income.findUnique({ where });
        if (existing?.isActive) {
          incomeSkipped.push({ source, month, year });
          continue;
        }
        const values = {
          amount,
          fiscalYear: toFiscalYear(month, year),
          description: "Imported from bank statement",
          isActive: true,
        };
        await tx.income.upsert({
          where,
          update: values,
          create: { userId, familyMemberId, source, month, year, ...values },
        });
        incomeCreated++;
      }

      return {
        expensesCreated: fresh.length,
        expensesSkipped: expenses.length - fresh.length,
        incomeCreated,
        incomeSkipped,
      };
    },
    { timeout: 20_000 },
  );
}
