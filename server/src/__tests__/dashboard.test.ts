import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";
import { getOverview } from "../services/dashboard.js";
import { getCalendarMonth } from "../services/calendar.js";
import { getEmergencyFundStatus } from "../services/budget.js";

const EMAIL = "dashboard-test@diary.app";
const OTHER_EMAIL = "dashboard-other@diary.app";
const PASSWORD = "Test1234!";
let cookies: string[];
let otherCookies: string[];
let userId: string;
let familyMemberId: string;
let loanId: string;
let accountId: string;

async function signUp(email: string) {
  await request(app).post("/api/auth/register").send({ name: "Dash", email, password: PASSWORD });
  const login = await request(app).post("/api/auth/login").send({ email, password: PASSWORD });
  return [login.headers["set-cookie"]].flat() as string[];
}

const post = (path: string, body: object) => request(app).post(path).set("Cookie", cookies).send(body);

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: [EMAIL, OTHER_EMAIL] } } });
  cookies = await signUp(EMAIL);
  otherCookies = await signUp(OTHER_EMAIL);
  userId = (await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })).id;

  familyMemberId = (await post("/api/family-members", { name: "Self", relationship: "self" })).body.data.id;
  accountId = (await post("/api/bank-accounts", {
    familyMemberId, bankName: "HDFC", accountType: "savings", accountNumberLast4: "1234", balance: 60000,
  })).body.data.id;
  await post("/api/fixed-deposits", {
    bankAccountId: accountId, principalAmount: 100000, interestRate: 7, startDate: "2025-05-01T00:00:00.000Z", maturityDate: "2026-05-01T00:00:00.000Z",
  });
  loanId = (await post("/api/loans", {
    familyMemberId, lenderName: "SBI", loanType: "home", principalAmount: 500000, outstandingAmount: 40000,
    emiAmount: 5000, interestRate: 8, tenureMonths: 120, startDate: "2025-01-01T00:00:00.000Z", emiDueDate: 5,
  })).body.data.id;
  await prisma.loan.update({ where: { id: loanId }, data: { createdAt: new Date("2025-01-01") } });
});

afterEach(() => vi.useRealTimers());

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: [EMAIL, OTHER_EMAIL] } } });
});

function setToday(date: string) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(date) });
}

describe("Overview", () => {
  it("reports the same net worth as the Net Worth page", async () => {
    const overview = await request(app).get("/api/dashboard/overview").set("Cookie", cookies);
    const netWorth = await request(app).get("/api/dashboard/net-worth").set("Cookie", cookies);
    expect(overview.body.data.netWorth.total).toBe(netWorth.body.data.netWorth / 100);
    expect(overview.body.data.netWorth.total).toBe(120000); // 60k bank + 100k FD - 40k loan
  });

  it("asks about an unpaid EMI only until it is marked paid", async () => {
    setToday("2026-06-10T08:00:00Z");
    const overdue = async () =>
      (await getOverview(userId)).needsAttention.filter((n) => n.entityId === loanId).length;
    expect(await overdue()).toBe(1);

    await prisma.loan.update({ where: { id: loanId }, data: { lastEmiPaidOn: new Date() } });
    expect(await overdue()).toBe(0);

    setToday("2026-07-10T08:00:00Z"); // next month's EMI is a new question
    expect(await overdue()).toBe(1);
  });

  it("shows an EMI due today as due in 0 days", async () => {
    setToday("2026-08-05T15:00:00Z");
    const { upcomingDues } = await getOverview(userId);
    expect(upcomingDues.find((d) => d.type === "loan")?.daysLeft).toBe(0);
  });

  it("PUT /api/loans/:id/emi-paid is limited to the owner", async () => {
    const mine = await request(app).put(`/api/loans/${loanId}/emi-paid`).set("Cookie", cookies).send({ paid: true });
    expect(mine.status).toBe(200);
    expect(mine.body.data.lastEmiPaidOn).not.toBeNull();
    const theirs = await request(app).put(`/api/loans/${loanId}/emi-paid`).set("Cookie", otherCookies).send({ paid: true });
    expect(theirs.status).toBe(404);
  });
});

describe("Calendar", () => {
  it("GET /api/calendar validates the month", async () => {
    const res = await request(app).get("/api/calendar?month=13&year=2026").set("Cookie", cookies);
    expect(res.status).toBe(400);
  });

  it("gathers EMIs, maturities, projected subscriptions and GST", async () => {
    await post("/api/subscriptions", {
      name: "Netflix", category: "ott", amount: 649, billingCycle: "quarterly", nextDueDate: "2026-02-28T00:00:00.000Z",
    });
    await request(app).put("/api/gst/profile").set("Cookie", cookies).send({ businessName: "Shop" });

    const may = await getCalendarMonth(userId, 5, 2026);
    const byType = Object.fromEntries(may.events.map((e) => [e.type, e]));
    expect(byType.loan_emi.date).toBe("2026-05-05");
    expect(byType.maturity.date).toBe("2026-05-01");
    expect(byType.subscription.date).toBe("2026-05-28");
    expect(byType.gst.date).toBe("2026-05-20");
    expect(may.totalOut).toBe(500000 + 64900);

    const june = await getCalendarMonth(userId, 6, 2026);
    expect(june.events.some((e) => e.type === "subscription")).toBe(false);
  });
});

describe("Emergency fund", () => {
  it("averages complete months only", async () => {
    await request(app).put(`/api/bank-accounts/${accountId}`).set("Cookie", cookies).send({ isEmergencyFund: true });
    for (const [date, amount] of [["2026-03-10", 10000], ["2026-04-10", 20000], ["2026-06-02", 99999]] as const) {
      const res = await post("/api/expenses", { familyMemberId, category: "groceries", amount, date: `${date}T00:00:00.000Z` });
      expect(res.status).toBe(201);
    }
    setToday("2026-06-15T08:00:00Z");
    const status = await getEmergencyFundStatus(userId);
    expect(status.avgMonthlyExpenses).toBe(1500000);
    expect(status.monthsCovered).toBe(4);
    expect(status.gapAmount).toBe(3000000);
  });
});

describe("Budget ownership", () => {
  it("cannot replace another user's budget items", async () => {
    const budget = await post("/api/budget", { month: 5, year: 2026, items: [{ category: "fuel", budgetAmount: 500 }] });
    const res = await request(app)
      .put(`/api/budget/${budget.body.data.id}`)
      .set("Cookie", otherCookies)
      .send({ items: [] });
    expect(res.status).toBe(404);
    expect(await prisma.budgetItem.count({ where: { budgetId: budget.body.data.id } })).toBe(1);
  });
});
