import type { ExpenseCategory, IncomeSource, Prisma, RecurringEntry, RecurringKind } from "@prisma/client";
import { toFiscalYear } from "@diary/shared";
import { prisma } from "../models/prisma.js";
import { addMonths, startOfDay, todayInIndia } from "../utils/dates.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";
import { toPaise } from "../utils/money.js";
import { assertFamilyMember } from "../utils/ownership.js";

/** Enough to catch up after a year away, without filling the books from a mistyped date. */
const MAX_CATCH_UP = 24;

const include = {
  familyMember: { select: { name: true, relationship: true } },
  fund: { select: { fundName: true } },
} as const;

export function listRecurring(userId: string) {
  return prisma.recurringEntry.findMany({
    where: { userId },
    include,
    orderBy: [{ isActive: "desc" }, { nextDate: "asc" }],
  });
}

export interface RecurringInput {
  familyMemberId: string;
  kind: RecurringKind;
  expenseCategory?: ExpenseCategory;
  incomeSource?: IncomeSource;
  fundId?: string;
  amount: number; // rupees
  description?: string;
  everyMonths: number;
  nextDate: string;
  endDate?: string | null;
}

export async function createRecurring(userId: string, data: RecurringInput) {
  await assertFamilyMember(userId, data.familyMemberId);
  if (data.kind === "sip") {
    const fund = await prisma.mutualFund.findFirst({ where: { id: data.fundId, userId, isActive: true } });
    if (!data.fundId || !fund) throw new NotFoundError("Mutual fund not found");
  }
  const nextDate = startOfDay(new Date(data.nextDate));
  const oldest = addMonths(todayInIndia(), -MAX_CATCH_UP * data.everyMonths);
  if (nextDate < oldest) throw new ValidationError("Choose a more recent first date");

  const entry = await prisma.recurringEntry.create({
    data: {
      userId,
      familyMemberId: data.familyMemberId,
      kind: data.kind,
      expenseCategory: data.kind === "expense" ? data.expenseCategory : null,
      incomeSource: data.kind === "income" ? data.incomeSource : null,
      fundId: data.kind === "sip" ? data.fundId : null,
      amount: toPaise(data.amount),
      description: data.description || null,
      everyMonths: data.everyMonths,
      dayOfMonth: nextDate.getUTCDate(),
      nextDate,
      endDate: data.endDate ? startOfDay(new Date(data.endDate)) : null,
    },
  });
  await createDueEntries(userId);
  return prisma.recurringEntry.findUniqueOrThrow({ where: { id: entry.id }, include });
}

export async function updateRecurring(
  id: string,
  userId: string,
  data: { amount?: number; description?: string; endDate?: string | null; isActive?: boolean },
) {
  const current = await prisma.recurringEntry.findFirst({ where: { id, userId } });
  if (!current) throw new NotFoundError("Repeating entry not found");

  // Resuming carries on from today rather than adding everything missed while paused
  let nextDate = current.nextDate;
  if (data.isActive && !current.isActive) {
    while (nextDate < todayInIndia()) nextDate = addMonths(nextDate, current.everyMonths, current.dayOfMonth);
  }
  return prisma.recurringEntry.update({
    where: { id, userId },
    data: {
      nextDate,
      ...(data.amount !== undefined && { amount: toPaise(data.amount) }),
      ...(data.description !== undefined && { description: data.description || null }),
      ...(data.endDate !== undefined && { endDate: data.endDate ? startOfDay(new Date(data.endDate)) : null }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
    },
    include,
  });
}

/** Stops future entries. The ones already added stay. */
export function deleteRecurring(id: string, userId: string) {
  return prisma.recurringEntry.delete({ where: { id, userId } });
}

async function addEntry(tx: Prisma.TransactionClient, entry: RecurringEntry): Promise<void> {
  const date = entry.nextDate;
  const common = { userId: entry.userId, familyMemberId: entry.familyMemberId, amount: entry.amount };
  if (entry.kind === "expense") {
    await tx.expense.create({
      data: { ...common, category: entry.expenseCategory ?? "other", date, description: entry.description },
    });
  } else if (entry.kind === "income") {
    const month = date.getUTCMonth() + 1;
    const year = date.getUTCFullYear();
    // One row per person, source and month: never replace what was typed in by hand
    await tx.income.createMany({
      data: {
        ...common,
        source: entry.incomeSource ?? "other",
        month,
        year,
        fiscalYear: toFiscalYear(month, year),
        description: entry.description,
      },
      skipDuplicates: true,
    });
  } else if (entry.fundId) {
    await tx.mFTransaction.create({
      data: { fundId: entry.fundId, type: "sip", amount: entry.amount, date, notes: entry.description },
    });
  }
}

/** Adds every entry that has fallen due. Safe to run twice, or at the same time. */
export async function createDueEntries(userId: string, today = todayInIndia()): Promise<number> {
  let added = 0;
  for (let round = 0; round <= MAX_CATCH_UP; round++) {
    const due = await prisma.recurringEntry.findMany({
      where: { userId, isActive: true, nextDate: { lte: today } },
    });
    if (due.length === 0) break;
    for (const entry of due) {
      const finished = entry.endDate !== null && entry.nextDate > entry.endDate;
      added += await prisma.$transaction(async (tx) => {
        // Moving the date on is the claim: a second run finds it changed and adds nothing
        const claim = await tx.recurringEntry.updateMany({
          where: { id: entry.id, nextDate: entry.nextDate, isActive: true },
          data: finished
            ? { isActive: false }
            : { nextDate: addMonths(entry.nextDate, entry.everyMonths, entry.dayOfMonth) },
        });
        if (claim.count === 0 || finished) return 0;
        await addEntry(tx, entry);
        return 1;
      });
    }
  }
  return added;
}
