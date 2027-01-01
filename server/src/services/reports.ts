import { createRequire } from "module";
import PDFDocument from "pdfkit";
import { EXPENSE_CATEGORY_LABELS, formatINR, type ExpenseCategory, type MonthlyReport } from "@diary/shared";
import { prisma } from "../models/prisma.js";
import { startOfDay, todayInIndia } from "../utils/dates.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";
import { getBudgetVsActual } from "./budget.js";
import { getNetWorth } from "./dashboard.js";
import { sendMonthlyReportEmail } from "./email.js";
import { getExpenseSummary } from "./expenses.js";

const LARGEST_COUNT = 5;

const monthName = (month: number, year: number) =>
  new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

async function totalIncome(userId: string, month: number, year: number): Promise<number> {
  const { _sum } = await prisma.income.aggregate({ where: { userId, isActive: true, month, year }, _sum: { amount: true } });
  return Number(_sum.amount ?? 0);
}

export async function getMonthlyReport(userId: string, month: number, year: number): Promise<MonthlyReport> {
  const before = new Date(Date.UTC(year, month - 2, 1));
  const previousMonth = before.getUTCMonth() + 1;
  const previousYear = before.getUTCFullYear();
  const [summary, budget, income, previousIncome, largest, netWorth] = await Promise.all([
    getExpenseSummary(userId, month, year),
    getBudgetVsActual(userId, month, year),
    totalIncome(userId, month, year),
    totalIncome(userId, previousMonth, previousYear),
    prisma.expense.findMany({
      where: {
        userId,
        isActive: true,
        date: { gte: new Date(Date.UTC(year, month - 1, 1)), lt: new Date(Date.UTC(year, month, 1)) },
      },
      orderBy: { amount: "desc" },
      take: LARGEST_COUNT,
    }),
    getNetWorth(userId),
  ]);

  const budgets = new Map(budget.items.filter((i) => i.budgeted > 0).map((i) => [i.category, i.budgeted]));
  const categories = (Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[])
    .map((category) => {
      const amount = summary.byCategory[category] ?? 0;
      return {
        category,
        label: EXPENSE_CATEGORY_LABELS[category],
        amount,
        change: amount - (summary.previous.byCategory[category] ?? 0),
        budget: budgets.get(category) ?? null,
      };
    })
    .filter((c) => c.amount > 0 || c.change !== 0)
    .sort((a, b) => b.amount - a.amount);

  const expenses = summary.totalPaise;
  const saved = income - expenses;
  const previous = {
    income: previousIncome,
    expenses: summary.previous.totalPaise,
    saved: previousIncome - summary.previous.totalPaise,
  };
  const report: Omit<MonthlyReport, "highlights"> = {
    month,
    year,
    income,
    expenses,
    saved,
    savingsRate: income > 0 ? Math.round((saved / income) * 100) : 0,
    previous,
    categories,
    largest: largest.map((e) => ({
      date: e.date.toISOString(),
      label: EXPENSE_CATEGORY_LABELS[e.category],
      description: e.description,
      amount: Number(e.amount),
    })),
    netWorth: netWorth.netWorth,
  };
  return { ...report, highlights: highlightsOf(report) };
}

function highlightsOf(r: Omit<MonthlyReport, "highlights">): string[] {
  const lines: string[] = [];
  if (r.income > 0) {
    lines.push(
      r.saved >= 0
        ? `You saved ${formatINR(r.saved)}, which is ${r.savingsRate}% of your income.`
        : `You spent ${formatINR(-r.saved)} more than you earned.`,
    );
  }
  if (r.previous.expenses > 0) {
    const change = r.expenses - r.previous.expenses;
    lines.push(
      change === 0
        ? "You spent the same as the month before."
        : `You spent ${formatINR(Math.abs(change))} ${change > 0 ? "more" : "less"} than the month before.`,
    );
    const rises = [...r.categories].sort((a, b) => b.change - a.change);
    if (rises[0]?.change > 0) lines.push(`${rises[0].label} went up the most, by ${formatINR(rises[0].change)}.`);
    const fall = rises[rises.length - 1];
    if (fall?.change < 0) lines.push(`${fall.label} went down the most, by ${formatINR(-fall.change)}.`);
  }
  const over = r.categories.filter((c) => c.budget !== null && c.amount > c.budget);
  if (over.length > 0) lines.push(`Over budget: ${over.map((c) => c.label).join(", ")}.`);
  return lines;
}

const require = createRequire(import.meta.url);
// The PDF's built-in fonts have no ₹ sign
const FONT = require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans.ttf");
const BOLD = require.resolve("dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf");

export function renderReportPdf(report: MonthlyReport): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50, info: { Title: `FinDiary report, ${monthName(report.month, report.year)}` } });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c)).on("end", () => resolve(Buffer.concat(chunks))).on("error", reject);

    const left = doc.page.margins.left;
    const width = doc.page.width - left * 2;
    const ink = "#0f172a";
    const quiet = "#475569";

    const heading = (text: string) => {
      if (doc.y > doc.page.height - 140) doc.addPage();
      doc.moveDown(1).font(BOLD).fontSize(13).fillColor(ink).text(text, left).moveDown(0.4);
    };
    /** One line of cells; the first is left aligned, the rest right aligned. */
    const row = (cells: string[], widths: number[], options: { bold?: boolean; color?: string } = {}) => {
      if (doc.y > doc.page.height - 80) doc.addPage();
      doc.font(options.bold ? BOLD : FONT).fontSize(9.5).fillColor(options.color ?? ink);
      const y = doc.y;
      let x = left;
      const height = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: widths[i] * width - 8 })));
      for (const [i, cell] of cells.entries()) {
        doc.text(cell, x, y, { width: widths[i] * width - 8, align: i === 0 ? "left" : "right" });
        x += widths[i] * width;
      }
      doc.moveTo(left, y + height + 4).lineTo(left + width, y + height + 4).lineWidth(0.5).strokeColor("#e2e8f0").stroke();
      doc.x = left;
      doc.y = y + height + 9;
    };
    const signed = (n: number) => (n > 0 ? `+${formatINR(n)}` : formatINR(n));

    doc.font(BOLD).fontSize(20).fillColor(ink).text(monthName(report.month, report.year));
    doc.font(FONT).fontSize(10).fillColor(quiet).text("FinDiary monthly report");
    doc.moveDown(0.8).fontSize(11).fillColor(ink);
    for (const line of report.highlights) doc.text(line).moveDown(0.3);

    heading("Summary");
    const three = [0.4, 0.3, 0.3];
    row(["", "This month", "Month before"], three, { bold: true, color: quiet });
    row(["Income", formatINR(report.income), formatINR(report.previous.income)], three);
    row(["Spending", formatINR(report.expenses), formatINR(report.previous.expenses)], three);
    row(["Saved", formatINR(report.saved), formatINR(report.previous.saved)], three, { bold: true });
    doc.font(FONT).fontSize(9.5).fillColor(quiet).text(`Net worth today: ${formatINR(report.netWorth)}`);

    if (report.categories.length > 0) {
      heading("Spending by category");
      const four = [0.4, 0.2, 0.2, 0.2];
      row(["Category", "Spent", "Change", "Budget"], four, { bold: true, color: quiet });
      for (const c of report.categories) {
        row([c.label, formatINR(c.amount), signed(c.change), c.budget === null ? "" : formatINR(c.budget)], four);
      }
    }
    if (report.largest.length > 0) {
      heading("Largest expenses");
      for (const e of report.largest) {
        const day = new Date(e.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
        row([`${day}  ${e.label}${e.description ? `: ${e.description}` : ""}`, formatINR(e.amount)], [0.75, 0.25]);
      }
    }
    doc.end();
  });
}

// ── By email ───────────────────────────────────────────────────────────────

const verified = (u: { emailVerified: boolean; provider: string }) => u.emailVerified || u.provider !== "local";

export async function getReportSettings(actorId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: actorId } });
  return { enabled: user.monthlyReportEnabled, email: user.email, emailVerified: verified(user) };
}

export async function updateReportSettings(actorId: string, enabled: boolean) {
  const settings = await getReportSettings(actorId);
  if (enabled && !settings.emailVerified) {
    throw new ValidationError("Verify your email address before turning on report emails");
  }
  await prisma.user.update({ where: { id: actorId }, data: { monthlyReportEnabled: enabled } });
  return { ...settings, enabled };
}

/** Emails a report on `financesOf` to one person. */
export async function emailReport(actorId: string, financesOf: string, month: number, year: number): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: actorId } });
  if (!user) throw new NotFoundError("User not found");
  if (!verified(user)) throw new ValidationError("Verify your email address first");
  const report = await getMonthlyReport(financesOf, month, year);
  return sendMonthlyReportEmail(user, monthName(month, year), report.highlights, await renderReportPdf(report));
}

/** Sends last month's report once to everyone who asked for it. Safe to call daily. */
export async function sendMonthlyReports(now = new Date()) {
  const today = startOfDay(todayInIndia(now));
  const last = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  const period = last.toISOString().slice(0, 7);
  const notSent = { OR: [{ monthlyReportSentFor: null }, { monthlyReportSentFor: { not: period } }] };
  const users = await prisma.user.findMany({
    where: { isActive: true, monthlyReportEnabled: true, ...notSent },
    include: { householdMembership: true },
  });
  const result = { sent: 0, failed: 0 };
  for (const user of users.filter(verified)) {
    const claim = await prisma.user.updateMany({
      where: { id: user.id, ...notSent },
      data: { monthlyReportSentFor: period },
    });
    if (claim.count === 0) continue;
    try {
      const financesOf = user.householdMembership?.ownerId ?? user.id;
      if (!(await emailReport(user.id, financesOf, last.getUTCMonth() + 1, last.getUTCFullYear()))) {
        throw new Error("Email was not accepted for sending");
      }
      result.sent++;
    } catch (error) {
      console.error(`[Reports] Could not email user ${user.id}:`, error);
      result.failed++;
      await prisma.user.update({ where: { id: user.id }, data: { monthlyReportSentFor: user.monthlyReportSentFor } });
    }
  }
  return result;
}
