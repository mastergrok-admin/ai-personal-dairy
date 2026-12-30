import type { Loan } from "@prisma/client";
import { prisma } from "../models/prisma.js";
import { dayInMonth, daysBetween, startOfDay } from "../utils/dates.js";
import { listStocks } from "./stocks.js";

const STALE_BALANCE_DAYS = 30;

function formatDay(date: Date): string {
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** A loan still being repaid, whose EMI schedule covers `date`. */
export function isEmiScheduled(
  loan: Pick<Loan, "startDate" | "endDate" | "outstandingAmount">,
  date: Date,
): boolean {
  return (
    loan.outstandingAmount > 0n && loan.startDate < date && (!loan.endDate || loan.endDate >= date)
  );
}

export async function getOverview(userId: string) {
  const [netWorth, bankAccounts, creditCards, loans, familyMemberCount] = await Promise.all([
    getNetWorth(userId),
    prisma.bankAccount.findMany({ where: { userId, isActive: true } }),
    prisma.creditCard.findMany({ where: { userId, isActive: true } }),
    prisma.loan.findMany({ where: { userId, isActive: true } }),
    prisma.familyMember.count({ where: { userId } }),
  ]);

  const now = new Date();
  const today = startOfDay(now);
  const month = now.getUTCMonth() + 1;
  const year = now.getUTCFullYear();

  const sum = (values: bigint[]) => values.reduce((s, v) => s + Number(v), 0);

  type Due = {
    type: "credit_card" | "loan";
    name: string;
    amount: number;
    dueDate: number;
    date: Date;
    daysLeft: number;
  };
  const upcomingDues: Due[] = [];
  const needsAttention: Array<{
    type: "stale_balance" | "overdue";
    title: string;
    description: string;
    entityId: string;
    entityType: string;
  }> = [];

  for (const account of bankAccounts) {
    const age = daysBetween(account.balanceUpdatedAt, now);
    if (age > STALE_BALANCE_DAYS) {
      needsAttention.push({
        type: "stale_balance",
        title: `${account.bankName} balance is ${age} days old`,
        description: "Update it to keep your net worth accurate",
        entityId: account.id,
        entityType: "bank_account",
      });
    }
  }

  for (const card of creditCards) {
    if (card.currentDue <= 0n) continue;
    const name = `${card.bankName} ${card.cardName}`;
    const amount = Number(card.currentDue) / 100;
    const dueThisMonth = dayInMonth(year, month, card.dueDate);
    if (dueThisMonth < today) {
      needsAttention.push({
        type: "overdue",
        title: `${name} payment overdue`,
        description: `Was due on ${formatDay(dueThisMonth)}, outstanding ₹${amount.toLocaleString("en-IN")}`,
        entityId: card.id,
        entityType: "credit_card",
      });
    }
    const date = dueThisMonth >= today ? dueThisMonth : dayInMonth(year, month + 1, card.dueDate);
    upcomingDues.push({
      type: "credit_card",
      name,
      amount,
      dueDate: card.dueDate,
      date,
      daysLeft: daysBetween(today, date),
    });
  }

  for (const loan of loans) {
    const name = `${loan.lenderName} ${loan.loanType}`;
    const amount = Number(loan.emiAmount) / 100;
    const dueThisMonth = dayInMonth(year, month, loan.emiDueDate);
    const paidThisMonth =
      loan.lastEmiPaidOn !== null &&
      loan.lastEmiPaidOn.getUTCFullYear() === year &&
      loan.lastEmiPaidOn.getUTCMonth() + 1 === month;

    // A loan entered after this month's due date gets the benefit of the doubt
    if (
      dueThisMonth < today &&
      !paidThisMonth &&
      startOfDay(loan.createdAt) <= dueThisMonth &&
      isEmiScheduled(loan, dueThisMonth)
    ) {
      needsAttention.push({
        type: "overdue",
        title: `${name} EMI not marked as paid`,
        description: `₹${amount.toLocaleString("en-IN")} was due on ${formatDay(dueThisMonth)}. Mark it paid on the Loans page`,
        entityId: loan.id,
        entityType: "loan",
      });
    }

    const date =
      dueThisMonth >= today && !paidThisMonth
        ? dueThisMonth
        : dayInMonth(year, month + 1, loan.emiDueDate);
    if (isEmiScheduled(loan, date)) {
      upcomingDues.push({
        type: "loan",
        name,
        amount,
        dueDate: loan.emiDueDate,
        date,
        daysLeft: daysBetween(today, date),
      });
    }
  }

  upcomingDues.sort((a, b) => a.daysLeft - b.daysLeft);
  const nextCardDue = upcomingDues.find((d) => d.type === "credit_card") ?? null;

  const { assets, liabilities } = netWorth;
  return {
    // Same figures as the Net Worth page, in rupees
    netWorth: {
      total: netWorth.netWorth / 100,
      assets: Object.values(assets).reduce((s, v) => s + v, 0) / 100,
      liabilities: Object.values(liabilities).reduce((s, v) => s + v, 0) / 100,
    },
    assetBreakdown: {
      bankAndFD: assets.bankAndFD / 100,
      investments: assets.investments / 100,
      gold: assets.gold / 100,
      properties: assets.properties / 100,
      lentToOthers: assets.lentToOthers / 100,
    },
    quickStats: {
      bankBalance: sum(bankAccounts.map((a) => a.balance)) / 100,
      cardDues: sum(creditCards.map((c) => c.currentDue)) / 100,
      nextDueDate: nextCardDue ? nextCardDue.date.toISOString() : null,
      nextDueDays: nextCardDue ? nextCardDue.daysLeft : null,
      loanEmiTotal:
        sum(loans.filter((l) => l.outstandingAmount > 0n).map((l) => l.emiAmount)) / 100,
      familyMemberCount,
    },
    upcomingDues: upcomingDues.map(({ date: _date, ...due }) => due),
    needsAttention,
  };
}

export async function getNetWorth(userId: string) {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0, 23, 59, 59);

  const [bankAccounts, loans, creditCards, lendings, incomes, expenses, mfs, ppf, epf, nps, po, sgb, gold, properties, stocks] = await Promise.all([
    prisma.bankAccount.findMany({
      where: { userId, isActive: true },
      include: { fixedDeposits: { where: { isActive: true, status: "active" } } },
    }),
    prisma.loan.findMany({ where: { userId, isActive: true } }),
    prisma.creditCard.findMany({ where: { userId, isActive: true } }),
    prisma.personalLending.findMany({
      where: { userId, isActive: true },
      include: { repayments: true },
    }),
    prisma.income.findMany({
      where: { userId, isActive: true, month, year },
    }),
    prisma.expense.findMany({
      where: { userId, isActive: true, date: { gte: monthStart, lte: monthEnd } },
    }),
    prisma.mutualFund.findMany({ where: { userId, isActive: true }, include: { transactions: true } }),
    prisma.pPFAccount.findMany({ where: { userId, isActive: true } }),
    prisma.ePFAccount.findMany({ where: { userId, isActive: true } }),
    prisma.nPSAccount.findMany({ where: { userId, isActive: true } }),
    prisma.postOfficeScheme.findMany({ where: { userId, isActive: true } }),
    prisma.sGBHolding.findMany({ where: { userId, isActive: true } }),
    prisma.goldHolding.findMany({ where: { userId, isActive: true } }),
    prisma.property.findMany({ where: { userId, isActive: true } }),
    listStocks(userId),
  ]);

  // Assets
  const bankAndFD = bankAccounts.reduce((s, a) => {
    const fdTotal = a.fixedDeposits.reduce((fs, fd) => fs + Number(fd.principalAmount), 0);
    return s + Number(a.balance) + fdTotal;
  }, 0);

  // MF logic (simplistic invested value as current for now)
  const mfValue = mfs.reduce((total, f) => {
    const buyTypes = ["sip", "lumpsum", "bonus"];
    const sellTypes = ["redemption", "switch_out"];
    const buyPaise = f.transactions.filter(t => buyTypes.includes(t.type)).reduce((s, t) => s + Number(t.amount), 0);
    const sellPaise = f.transactions.filter(t => sellTypes.includes(t.type)).reduce((s, t) => s + Number(t.amount), 0);
    return total + Math.max(0, buyPaise - sellPaise);
  }, 0);

  const ppfValue = ppf.reduce((s, a) => s + Number(a.currentBalance), 0);
  const epfValue = epf.reduce((s, a) => s + Number(a.currentBalance), 0);
  const npsValue = nps.reduce((s, a) => s + Number(a.currentCorpus), 0);
  const poValue = po.reduce((s, a) => s + Number(a.maturityAmount), 0);
  const sgbValue = sgb.reduce((s, a) => s + (a.units * Number(a.currentPrice)), 0);
  
  const goldValue = gold.reduce((s, l) => s + (l.weightGrams * Number(l.currentPricePerGram)), 0);
  const propertyValue = properties.reduce((s, l) => s + Number(l.currentValue), 0);

  const stockValue = stocks.reduce((s, h) => s + h.currentValue, 0);

  const investments = stockValue + mfValue + ppfValue + epfValue + npsValue + poValue + sgbValue;

  const lentToOthers = lendings
    .filter((l) => l.direction === "lent" && l.status !== "settled")
    .reduce((s, l) => {
      const repaid = l.repayments.reduce((rs, r) => rs + Number(r.amount), 0);
      return s + Math.max(0, Number(l.principalAmount) - repaid);
    }, 0);

  // Liabilities
  const loanOutstanding = loans.reduce((s, l) => s + Number(l.outstandingAmount), 0);
  const creditCardDues = creditCards.reduce((s, c) => s + Number(c.currentDue), 0);
  const borrowedFromOthers = lendings
    .filter((l) => l.direction === "borrowed" && l.status !== "settled")
    .reduce((s, l) => {
      const repaid = l.repayments.reduce((rs, r) => rs + Number(r.amount), 0);
      return s + Math.max(0, Number(l.principalAmount) - repaid);
    }, 0);

  const totalAssets = bankAndFD + investments + goldValue + propertyValue + lentToOthers;
  const totalLiabilities = loanOutstanding + creditCardDues + borrowedFromOthers;

  // Monthly P&L
  const monthlyIncome = incomes.reduce((s, i) => s + Number(i.amount), 0);
  const monthlyExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const savingsRate = monthlyIncome > 0
    ? Math.round(((monthlyIncome - monthlyExpenses) / monthlyIncome) * 100)
    : 0;

  return {
    assets: { bankAndFD, investments, gold: goldValue, properties: propertyValue, lentToOthers },
    liabilities: { loans: loanOutstanding, creditCards: creditCardDues, borrowedFromOthers },
    netWorth: totalAssets - totalLiabilities,
    monthlySummary: { month, year, income: monthlyIncome, expenses: monthlyExpenses, savingsRate },
  };
}
