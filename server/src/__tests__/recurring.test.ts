import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";
import { getBudgetAlerts } from "../services/budget.js";
import { createDueEntries } from "../services/recurring.js";
import { addMonths, todayInIndia } from "../utils/dates.js";

const EMAIL = "recurring-test@diary.app";
let cookies: string[];
let userId: string;
let familyMemberId: string;

const post = (path: string, body: object) => request(app).post(`/api${path}`).set("Cookie", cookies).send(body);
const day = (d: string) => new Date(`${d}T00:00:00.000Z`);

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  const res = await request(app).post("/api/auth/register").send({ name: "R", email: EMAIL, password: "Test1234!" });
  cookies = [res.headers["set-cookie"]].flat() as string[];
  userId = res.body.data.user.id;
  familyMemberId = (await post("/family-members", { name: "R", relationship: "self" })).body.data.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

const expenses = (category: "rent" | "school_fees") =>
  prisma.expense.findMany({ where: { userId, category }, orderBy: { date: "asc" } });

describe("Repeating entries", () => {
  it("catches up from the first date, straight away", async () => {
    const first = addMonths(todayInIndia(), -2);
    const res = await post("/recurring", {
      familyMemberId, kind: "expense", expenseCategory: "rent", amount: 18000, everyMonths: 1, nextDate: first.toISOString(),
    });
    expect(res.status).toBe(201);
    expect(await expenses("rent")).toHaveLength(3);
    expect(new Date(res.body.data.nextDate) > todayInIndia()).toBe(true);
  });

  it("keeps the 31st, ends on time, and never adds twice", async () => {
    await prisma.recurringEntry.create({
      data: {
        userId, familyMemberId, kind: "expense", expenseCategory: "school_fees", amount: 100n,
        dayOfMonth: 31, nextDate: day("2030-01-31"), endDate: day("2030-03-31"),
      },
    });
    await Promise.all([1, 2, 3].map(() => createDueEntries(userId, day("2030-02-28"))));
    await createDueEntries(userId, day("2030-06-30"));
    const dates = (await expenses("school_fees")).map((e) => e.date.toISOString().slice(0, 10));
    expect(dates).toEqual(["2030-01-31", "2030-02-28", "2030-03-31"]);
  });

  it("does not replace income typed in by hand", async () => {
    await post("/income", { familyMemberId, source: "salary", amount: 90000, month: 1, year: 2031 });
    await prisma.recurringEntry.create({
      data: { userId, familyMemberId, kind: "income", incomeSource: "salary", amount: 8000000n, dayOfMonth: 1, nextDate: day("2031-01-01") },
    });
    await createDueEntries(userId, day("2031-02-01"));
    const rows = await prisma.income.findMany({ where: { userId, year: 2031 }, orderBy: { month: "asc" } });
    expect(rows.map((r) => Number(r.amount))).toEqual([9000000, 8000000]);
  });

  it("records SIPs, and rejects someone else's fund", async () => {
    const bad = await post("/recurring", {
      familyMemberId, kind: "sip", fundId: "nope", amount: 5000, everyMonths: 1, nextDate: todayInIndia().toISOString(),
    });
    expect(bad.status).toBe(404);
    const fund = (await post("/mutual-funds", { familyMemberId, fundName: "F", amcName: "A", schemeType: "equity" })).body.data;
    const ok = await post("/recurring", {
      familyMemberId, kind: "sip", fundId: fund.id, amount: 5000, everyMonths: 1, nextDate: todayInIndia().toISOString(),
    });
    expect(ok.status).toBe(201);
    const txs = await prisma.mFTransaction.findMany({ where: { fundId: fund.id } });
    expect(txs.map((t) => [t.type, Number(t.amount)])).toEqual([["sip", 500000]]);
  });

  it("skips what was missed while paused", async () => {
    const entry = await prisma.recurringEntry.create({
      data: {
        userId, familyMemberId, kind: "expense", expenseCategory: "clothing", amount: 100n, isActive: false,
        dayOfMonth: 1, nextDate: day("2025-01-01"),
      },
    });
    const res = await request(app).put(`/api/recurring/${entry.id}`).set("Cookie", cookies).send({ isActive: true });
    expect(new Date(res.body.data.nextDate) >= todayInIndia()).toBe(true);
    expect(await prisma.expense.count({ where: { userId, category: "clothing" } })).toBe(0);
  });
});

describe("Budget alerts", () => {
  it("warns from 80%, worst first, with the days left", async () => {
    const spend = (category: string, amount: number) =>
      post("/expenses", { familyMemberId, category, amount, date: "2032-04-10T00:00:00.000Z" });
    await post("/budget", {
      month: 4, year: 2032,
      items: [["fuel", 1000], ["medical", 1000], ["groceries", 1000]].map(([category, budgetAmount]) => ({ category, budgetAmount })),
    });
    await spend("fuel", 800);
    await spend("medical", 1200);
    await spend("groceries", 799);
    await spend("religious", 5000); // no budget, so nothing to warn about
    const alerts = await getBudgetAlerts(userId, day("2032-04-18"));
    expect(alerts.map((a) => [a.category, a.percent, a.level, a.daysLeft])).toEqual([
      ["medical", 120, "over", 12],
      ["fuel", 80, "near", 12],
    ]);
  });
});
