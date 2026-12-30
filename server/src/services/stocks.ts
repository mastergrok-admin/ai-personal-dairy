import { prisma } from "../models/prisma.js";
import { toPaise } from "../utils/money.js";
import type { Exchange, StockHolding, StockTransaction, StockTransactionType } from "@prisma/client";
import { NotFoundError, ValidationError } from "../utils/errors.js";
import { assertFamilyMember } from "../utils/ownership.js";

type LedgerEntry = Pick<StockTransaction, "type" | "quantity" | "price" | "brokerage" | "date" | "createdAt">;

const EPSILON = 1e-6;

/**
 * Replays transactions in date order using the average-cost method.
 * `quantity` is a share count, except for splits where it is the ratio
 * (5 means every share becomes 5).
 */
export function replayTransactions(transactions: LedgerEntry[]) {
  let units = 0;
  let cost = 0; // paise, including buy brokerage
  let realizedPL = 0;
  let dividendIncome = 0;
  let oversold = false;

  const ordered = [...transactions].sort(
    (a, b) => a.date.getTime() - b.date.getTime() || a.createdAt.getTime() - b.createdAt.getTime()
  );

  for (const tx of ordered) {
    const gross = Number(tx.price) * tx.quantity;
    switch (tx.type) {
      case "buy":
        units += tx.quantity;
        cost += gross + Number(tx.brokerage);
        break;
      case "sell": {
        if (tx.quantity > units + EPSILON) oversold = true;
        const avgCost = units > 0 ? cost / units : 0;
        const costOfSold = avgCost * Math.min(tx.quantity, units);
        realizedPL += gross - Number(tx.brokerage) - costOfSold;
        cost -= costOfSold;
        units = Math.max(0, units - tx.quantity);
        if (units < EPSILON) {
          units = 0;
          cost = 0;
        }
        break;
      }
      case "bonus":
        units += tx.quantity; // free shares: cost unchanged, average falls
        break;
      case "split":
        units *= tx.quantity;
        break;
      case "dividend":
        dividendIncome += gross;
        break;
    }
  }

  return {
    totalUnits: Math.round(units * 1000) / 1000,
    investedValue: Math.round(cost),
    avgBuyPrice: units > 0 ? Math.round(cost / units) : 0,
    realizedPL: Math.round(realizedPL),
    dividendIncome: Math.round(dividendIncome),
    oversold,
  };
}

function withComputed<T extends StockHolding & { transactions: StockTransaction[] }>(holding: T) {
  const { oversold: _oversold, ...position } = replayTransactions(holding.transactions);
  const currentValue = Math.round(position.totalUnits * Number(holding.currentPrice));
  const unrealizedPL = currentValue - position.investedValue;
  return {
    ...holding,
    ...position,
    currentValue,
    unrealizedPL,
    unrealizedPLPercent:
      position.investedValue > 0
        ? Math.round((unrealizedPL / position.investedValue) * 10000) / 100
        : 0,
  };
}

export async function listStocks(userId: string) {
  const holdings = await prisma.stockHolding.findMany({
    where: { userId, isActive: true },
    include: {
      familyMember: { select: { name: true, relationship: true } },
      transactions: { orderBy: { date: "desc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  return holdings.map(withComputed);
}

export async function getStockSummary(userId: string) {
  const holdings = await listStocks(userId);
  return {
    totalInvested: holdings.reduce((s, h) => s + h.investedValue, 0),
    totalCurrentValue: holdings.reduce((s, h) => s + h.currentValue, 0),
    totalUnrealizedPL: holdings.reduce((s, h) => s + h.unrealizedPL, 0),
    totalRealizedPL: holdings.reduce((s, h) => s + h.realizedPL, 0),
    totalDividends: holdings.reduce((s, h) => s + h.dividendIncome, 0),
    holdingsCount: holdings.length,
  };
}

export async function createStock(
  userId: string,
  data: {
    familyMemberId: string;
    companyName: string;
    tickerSymbol: string;
    exchange: Exchange;
    brokerName?: string;
    dematLast4?: string;
    currentPrice: number;
  }
) {
  await assertFamilyMember(userId, data.familyMemberId);
  const holding = await prisma.stockHolding.create({
    data: {
      userId,
      familyMemberId: data.familyMemberId,
      companyName: data.companyName,
      tickerSymbol: data.tickerSymbol.toUpperCase(),
      exchange: data.exchange,
      brokerName: data.brokerName ?? null,
      dematLast4: data.dematLast4 ?? null,
      currentPrice: toPaise(data.currentPrice),
      priceUpdatedAt: new Date(),
    },
    include: {
      familyMember: { select: { name: true, relationship: true } },
      transactions: true,
    },
  });
  return withComputed(holding);
}

export async function updateStock(
  id: string,
  userId: string,
  data: { companyName?: string; brokerName?: string; currentPrice?: number }
) {
  const holding = await prisma.stockHolding.update({
    where: { id, userId },
    data: {
      ...(data.companyName !== undefined && { companyName: data.companyName }),
      ...(data.brokerName !== undefined && { brokerName: data.brokerName }),
      ...(data.currentPrice !== undefined && {
        currentPrice: toPaise(data.currentPrice),
        priceUpdatedAt: new Date(),
      }),
    },
    include: {
      familyMember: { select: { name: true, relationship: true } },
      transactions: { orderBy: { date: "desc" } },
    },
  });
  return withComputed(holding);
}

export async function deleteStock(id: string, userId: string) {
  return prisma.stockHolding.update({ where: { id, userId }, data: { isActive: false } });
}

async function getOwnedHolding(holdingId: string, userId: string) {
  const holding = await prisma.stockHolding.findFirst({
    where: { id: holdingId, userId, isActive: true },
    include: { transactions: { orderBy: { date: "desc" } } },
  });
  if (!holding) throw new NotFoundError("Holding not found");
  return holding;
}

export async function getTransactions(holdingId: string, userId: string) {
  return (await getOwnedHolding(holdingId, userId)).transactions;
}

export async function addTransaction(
  holdingId: string,
  userId: string,
  data: {
    type: StockTransactionType;
    quantity: number;
    price: number;
    date: string;
    brokerage?: number;
    notes?: string;
  }
) {
  const holding = await getOwnedHolding(holdingId, userId);
  const tx = {
    type: data.type,
    quantity: data.quantity,
    price: toPaise(data.price),
    date: new Date(data.date),
    brokerage: toPaise(data.brokerage ?? 0),
    notes: data.notes ?? null,
  };
  if (replayTransactions([...holding.transactions, { ...tx, createdAt: new Date() }]).oversold) {
    throw new ValidationError("You can't sell more shares than you held on that date");
  }
  return prisma.stockTransaction.create({ data: { holdingId, ...tx } });
}

export async function removeTransaction(txId: string, holdingId: string, userId: string) {
  const holding = await getOwnedHolding(holdingId, userId);
  const remaining = holding.transactions.filter((t) => t.id !== txId);
  if (remaining.length === holding.transactions.length) {
    throw new NotFoundError("Transaction not found");
  }
  if (replayTransactions(remaining).oversold) {
    throw new ValidationError("Later sales depend on these shares. Remove those sales first");
  }
  return prisma.stockTransaction.delete({ where: { id: txId, holdingId } });
}
