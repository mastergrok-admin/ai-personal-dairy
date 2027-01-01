import type { CalendarEvent, CalendarEventType, CalendarMonthResponse } from "@diary/shared";
import { prisma } from "../models/prisma.js";
import { dayInMonth, daysBetween, occurrenceInMonth } from "../utils/dates.js";
import { isEmiScheduled } from "./dashboard.js";
import { CYCLE_MONTHS } from "./subscriptions.js";

const REMINDER_STEP = { monthly: 1, quarterly: 3, yearly: 12 } as const;

export interface UpcomingEvent extends CalendarEvent {
  daysLeft: number;
}

/** Events from `from` through `days` later, without bills already paid this month. */
export async function getUpcomingEvents(userId: string, from: Date, days: number): Promise<UpcomingEvent[]> {
  const year = from.getUTCFullYear();
  const month = from.getUTCMonth() + 1;
  const last = new Date(Date.UTC(year, month - 1, from.getUTCDate() + days));
  const monthCount = (last.getUTCFullYear() - year) * 12 + last.getUTCMonth() + 1 - month + 1;
  const months = await Promise.all(
    Array.from({ length: monthCount }, (_, i) => {
      const start = new Date(Date.UTC(year, month - 1 + i, 1));
      return getCalendarMonth(userId, start.getUTCMonth() + 1, start.getUTCFullYear());
    }),
  );
  const paidLoans = await prisma.loan.findMany({
    where: { userId, lastEmiPaidOn: { gte: new Date(Date.UTC(year, month - 1, 1)) } },
    select: { id: true },
  });
  const paid = new Set(paidLoans.map((l) => `loan_emi-${l.id}`));

  return months
    .flatMap((m) => m.events)
    .map((e) => ({ ...e, daysLeft: daysBetween(from, new Date(e.date)) }))
    .filter((e) => {
      if (e.daysLeft < 0 || e.daysLeft > days) return false;
      const thisMonth = Number(e.date.slice(5, 7)) === month;
      if (thisMonth && paid.has(e.id)) return false;
      // A card with nothing owing this month has no bill to pay
      return !(thisMonth && e.type === "credit_card" && e.amount === null);
    });
}

/** Every dated money event and deadline in a month, gathered from all modules. */
export async function getCalendarMonth(
  userId: string,
  month: number,
  year: number,
): Promise<CalendarMonthResponse> {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1)); // exclusive
  const within = { gte: start, lt: end };
  const active = { userId, isActive: true };
  // GST for a month is filed in the following month
  const gstPeriod = month === 1 ? { month: 12, year: year - 1 } : { month: month - 1, year };

  const [
    cards, loans, funds, chits, deposits, schemes, bonds, policies, subscriptions,
    reminders, goals, vehicles, documents, lendings, business, gstEntry,
  ] = await Promise.all([
    prisma.creditCard.findMany({ where: active }),
    prisma.loan.findMany({ where: active }),
    prisma.mutualFund.findMany({ where: { ...active, sipDate: { not: null } } }),
    prisma.chitFund.findMany({ where: { ...active, endDate: { gte: start } } }),
    prisma.fixedDeposit.findMany({ where: { ...active, status: "active", maturityDate: within } }),
    prisma.postOfficeScheme.findMany({ where: { ...active, maturityDate: within } }),
    prisma.sGBHolding.findMany({ where: { ...active, maturityDate: within } }),
    prisma.insurancePolicy.findMany({ where: { ...active, renewalDate: within } }),
    prisma.subscription.findMany({ where: active }),
    prisma.reminder.findMany({ where: { ...active, type: "custom" } }),
    prisma.financialGoal.findMany({ where: { ...active, isAchieved: false, targetDate: within } }),
    prisma.vehicle.findMany({
      where: { ...active, OR: [{ pucExpiryDate: within }, { rcRenewalDate: within }] },
    }),
    prisma.documentRecord.findMany({ where: { ...active, expiryDate: within } }),
    prisma.personalLending.findMany({
      where: { ...active, status: { not: "settled" }, expectedRepaymentDate: within },
      include: { repayments: true },
    }),
    prisma.businessProfile.findUnique({ where: { userId } }),
    prisma.gSTEntry.findUnique({ where: { userId_month_year: { userId, ...gstPeriod } } }),
  ]);

  const events: CalendarEvent[] = [];
  function add(
    type: CalendarEventType,
    id: string,
    date: Date | null,
    title: string,
    link: string,
    amount: bigint | number | null = null,
    direction: CalendarEvent["direction"] = null,
  ) {
    if (!date || date < start || date >= end) return;
    events.push({
      id: `${type}-${id}`,
      date: date.toISOString().slice(0, 10),
      type,
      title,
      link,
      amount: amount === null ? null : Math.round(Number(amount)),
      direction,
    });
  }

  const now = new Date();
  const isCurrentMonth = now.getUTCFullYear() === year && now.getUTCMonth() + 1 === month;

  for (const c of cards) {
    // Only the current statement's amount is known
    const due = isCurrentMonth && c.currentDue > 0n ? c.currentDue : null;
    add("credit_card", c.id, dayInMonth(year, month, c.dueDate), `${c.bankName} ${c.cardName} bill`, "/credit-cards", due, due ? "out" : null);
  }
  for (const l of loans) {
    const date = dayInMonth(year, month, l.emiDueDate);
    if (isEmiScheduled(l, date)) add("loan_emi", l.id, date, `${l.lenderName} EMI`, "/loans", l.emiAmount, "out");
  }
  for (const f of funds) {
    const date = dayInMonth(year, month, f.sipDate!);
    if (!f.sipStartDate || f.sipStartDate <= date) add("sip", f.id, date, `${f.fundName} SIP`, "/investments", f.sipAmount, "out");
  }
  for (const c of chits) {
    const date = occurrenceInMonth(c.startDate, 1, month, year);
    if (date && date <= c.endDate) add("chit_fund", c.id, date, `${c.organizerName} chit fund`, "/investments", c.monthlyContrib, "out");
  }
  for (const d of deposits) add("maturity", d.id, d.maturityDate, "Fixed deposit matures", "/bank-accounts", d.maturityAmount, "in");
  for (const s of schemes) add("maturity", s.id, s.maturityDate, `${s.schemeType.toUpperCase()} matures`, "/investments", s.maturityAmount, "in");
  for (const b of bonds) add("maturity", b.id, b.maturityDate, `${b.seriesName} matures`, "/investments", b.units * Number(b.currentPrice), "in");
  for (const p of policies) add("insurance", p.id, p.renewalDate, `${p.insurerName} premium`, "/insurance", p.premiumAmount, "out");
  for (const s of subscriptions) {
    add("subscription", s.id, occurrenceInMonth(s.nextDueDate, CYCLE_MONTHS[s.billingCycle], month, year, s.dueDay), s.name, "/subscriptions", s.amount, "out");
  }
  for (const r of reminders) {
    let date: Date | null = null;
    if (r.frequency === "once") date = r.dueDate;
    else if (r.recurringDay && (r.frequency === "monthly" || !r.dueDate)) {
      date = occurrenceInMonth(r.dueDate ?? r.createdAt, REMINDER_STEP[r.frequency], month, year, r.recurringDay);
    } else if (r.dueDate) date = occurrenceInMonth(r.dueDate, REMINDER_STEP[r.frequency], month, year);
    add("reminder", r.id, date, r.title, "/reminders");
  }
  for (const g of goals) add("goal", g.id, g.targetDate, `${g.name} target date`, "/goals");
  for (const v of vehicles) {
    add("vehicle", `${v.id}-puc`, v.pucExpiryDate, `${v.make} ${v.model} PUC expires`, "/vehicles");
    add("vehicle", `${v.id}-rc`, v.rcRenewalDate, `${v.make} ${v.model} RC renewal`, "/vehicles");
  }
  for (const d of documents) add("document", d.id, d.expiryDate, `${d.name} expires`, "/documents");
  for (const l of lendings) {
    const outstanding = Number(l.principalAmount) - l.repayments.reduce((s, r) => s + Number(r.amount), 0);
    const lent = l.direction === "lent";
    add("lending", l.id, l.expectedRepaymentDate, lent ? `${l.personName} repays you` : `Repay ${l.personName}`, "/lending", Math.max(0, outstanding), lent ? "in" : "out");
  }
  if (business?.isComposition) {
    // CMP-08: 18th of the month after each quarter
    if (month % 3 === 1) add("gst", "cmp08", dayInMonth(year, month, 18), "CMP-08 due", "/gst");
  } else if (business && !gstEntry?.filed) {
    add("gst", "gstr3b", dayInMonth(year, month, 20), "GSTR-3B due", "/gst", gstEntry?.netGstPayable ?? null, gstEntry ? "out" : null);
  }

  events.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  const total = (direction: "in" | "out") =>
    events.filter((e) => e.direction === direction).reduce((s, e) => s + (e.amount ?? 0), 0);

  return { month, year, totalOut: total("out"), totalIn: total("in"), events };
}
