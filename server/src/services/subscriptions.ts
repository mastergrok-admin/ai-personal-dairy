import { prisma } from "../models/prisma.js";
import { toPaise } from "../utils/money.js";
import { addMonths, daysBetween } from "../utils/dates.js";
import type { Subscription, SubscriptionCategory, BillingCycle } from "@prisma/client";

export const CYCLE_MONTHS: Record<BillingCycle, number> = {
  monthly: 1,
  quarterly: 3,
  half_yearly: 6,
  annual: 12,
};

function withFlags(sub: Subscription) {
  const daysUntilDue = daysBetween(new Date(), sub.nextDueDate);
  return {
    ...sub,
    daysUntilDue,
    dueSoon: daysUntilDue <= 3,
    monthlyEquivalent: Math.round(Number(sub.amount) / CYCLE_MONTHS[sub.billingCycle]),
  };
}

export async function listSubscriptions(userId: string) {
  const subs = await prisma.subscription.findMany({
    where: { userId, isActive: true },
    orderBy: { nextDueDate: "asc" },
  });
  return subs.map(withFlags);
}

export async function getSubscriptionSummary(userId: string) {
  const subs = await prisma.subscription.findMany({ where: { userId, isActive: true } });
  const totalAnnualSpend = subs.reduce(
    (s, sub) => s + (Number(sub.amount) * 12) / CYCLE_MONTHS[sub.billingCycle],
    0
  );
  return {
    totalMonthlySpend: Math.round(totalAnnualSpend / 12),
    totalAnnualSpend,
    count: subs.length,
  };
}

export async function createSubscription(
  userId: string,
  data: {
    name: string;
    category: SubscriptionCategory;
    amount: number;
    billingCycle: BillingCycle;
    nextDueDate: string;
    autoPay?: boolean;
    notes?: string;
  }
) {
  const sub = await prisma.subscription.create({
    data: {
      userId,
      name: data.name,
      category: data.category,
      amount: toPaise(data.amount),
      billingCycle: data.billingCycle,
      nextDueDate: new Date(data.nextDueDate),
      dueDay: new Date(data.nextDueDate).getUTCDate(),
      autoPay: data.autoPay ?? false,
      notes: data.notes ?? null,
    },
  });
  return withFlags(sub);
}

export async function updateSubscription(
  id: string,
  userId: string,
  data: {
    name?: string;
    amount?: number;
    billingCycle?: BillingCycle;
    nextDueDate?: string;
    autoPay?: boolean;
    notes?: string;
  }
) {
  const sub = await prisma.subscription.update({
    where: { id, userId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.amount !== undefined && { amount: toPaise(data.amount) }),
      ...(data.billingCycle !== undefined && { billingCycle: data.billingCycle }),
      ...(data.nextDueDate !== undefined && {
        nextDueDate: new Date(data.nextDueDate),
        dueDay: new Date(data.nextDueDate).getUTCDate(),
      }),
      ...(data.autoPay !== undefined && { autoPay: data.autoPay }),
      ...(data.notes !== undefined && { notes: data.notes }),
    },
  });
  return withFlags(sub);
}

export async function deleteSubscription(id: string, userId: string) {
  return prisma.subscription.update({ where: { id, userId }, data: { isActive: false } });
}

export async function renewSubscription(id: string, userId: string) {
  const sub = await prisma.subscription.findFirst({ where: { id, userId, isActive: true } });
  if (!sub) return null;
  const newDueDate = addMonths(sub.nextDueDate, CYCLE_MONTHS[sub.billingCycle], sub.dueDay);
  const updated = await prisma.subscription.update({
    where: { id },
    data: { nextDueDate: newDueDate },
  });
  return withFlags(updated);
}
