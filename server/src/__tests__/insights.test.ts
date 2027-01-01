import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";
import { getUpcomingEvents } from "../services/calendar.js";
import { getMoneyPicture } from "../services/planning.js";
import { applyPrices, parseNavFile, parseStockFile } from "../services/prices.js";

const EMAIL = "insights-test@diary.app";
let cookies: string[];
let userId: string;
let familyMemberId: string;

const post = async (path: string, body: object) => {
  const res = await request(app).post(`/api${path}`).set("Cookie", cookies).send(body);
  expect(res.status, `${path}: ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body.data;
};
const get = (path: string) => request(app).get(`/api${path}`).set("Cookie", cookies);
const day = (d: string) => new Date(`${d}T00:00:00.000Z`);
const binary = (path: string) =>
  get(path).buffer(true).parse((res, done) => {
    const chunks: Buffer[] = [];
    res.on("data", (c: Buffer) => chunks.push(c)).on("end", () => done(null, Buffer.concat(chunks)));
  });

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  const res = await request(app).post("/api/auth/register").send({ name: "I", email: EMAIL, password: "Test1234!" });
  cookies = [res.headers["set-cookie"]].flat() as string[];
  userId = res.body.data.user.id;
  familyMemberId = (await post("/family-members", { name: "I", relationship: "self" })).id;
  const expense = (category: string, amount: number, date: string, description?: string) =>
    post("/expenses", { familyMemberId, category, amount, date: `${date}T00:00:00.000Z`, description });
  await expense("rent", 20000, "2026-04-02");
  await expense("fuel", 3000, "2026-04-09");
  await expense("rent", 20000, "2026-05-02");
  await expense("medical", 6000, "2026-05-12", "Dentist");
  await expense("fuel", 1000, "2026-05-20");
  for (const month of [4, 5]) await post("/income", { familyMemberId, source: "salary", amount: 90000, month, year: 2026 });
  await post("/budget", { month: 5, year: 2026, items: [{ category: "medical", budgetAmount: 5000 }] });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

describe("Monthly report", () => {
  it("compares with the month before and says what changed", async () => {
    const report = (await get("/reports/monthly?month=5&year=2026")).body.data;
    expect(report).toMatchObject({ income: 9000000, expenses: 2700000, saved: 6300000, savingsRate: 70 });
    expect(report.categories[0]).toMatchObject({ category: "rent", change: 0, budget: null });
    expect(report.largest[1]).toMatchObject({ description: "Dentist", amount: 600000 });
    expect(report.highlights).toEqual([
      "You saved ₹63,000, which is 70% of your income.",
      "You spent ₹4,000 more than the month before.",
      "Medical & Medicines went up the most, by ₹6,000.",
      "Fuel went down the most, by ₹2,000.",
      "Over budget: Medical & Medicines.",
    ]);
  });

  it("makes a PDF", async () => {
    const res = await binary("/reports/monthly.pdf?month=5&year=2026");
    expect(res.headers["content-type"]).toBe("application/pdf");
    expect(res.body.subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("says so when emails aren't set up", async () => {
    const res = await request(app).post("/api/reports/email").set("Cookie", cookies).send({ month: 5, year: 2026 });
    expect(res.status).toBe(501);
  });
});

describe("Tax export", () => {
  it("makes a workbook, keeping text that looks like a formula as text", async () => {
    await request(app).post("/api/tax/deductions").set("Cookie", cookies)
      .send({ fiscalYear: "2026-27", section: "sec80G_donation", amount: 500, description: "=HYPERLINK(1)" });
    const res = await binary("/tax/export?fiscalYear=2026-27");
    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toContain("findiary-tax-2026-27.xlsx");
    expect(res.body.subarray(0, 2).toString()).toBe("PK");
  });
});

describe("Money picture", () => {
  it("averages complete months and adds up what's due", async () => {
    await post("/bank-accounts", { familyMemberId, bankName: "B", accountType: "savings", accountNumberLast4: "1111", balance: 50000 });
    await post("/subscriptions", { name: "Net", category: "ott", amount: 500, billingCycle: "monthly", nextDueDate: "2026-06-20T00:00:00.000Z" });
    const picture = await getMoneyPicture(userId, day("2026-06-10"));
    expect(picture).toMatchObject({
      monthlyIncome: 9000000, monthlyExpenses: 2500000, cash: 5000000, upcoming: 50000, monthsOfData: 2,
    });
  });

  it("lists upcoming events across months", async () => {
    const events = await getUpcomingEvents(userId, day("2026-06-21"), 60);
    expect(events.map((e) => [e.date, e.daysLeft])).toEqual([["2026-07-20", 29], ["2026-08-20", 60]]);
  });
});

describe("Market prices", () => {
  const NAV_FILE = [
    "Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date",
    "", "Open Ended Schemes(Equity Scheme - Flexi Cap Fund)", "PPFAS Mutual Fund",
    "122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;100.0000;05-Jan-2027",
    "100001;-;-;Closed Fund;Regular Plan;-;N.A.;05-Jan-2027",
  ].join("\r\n");
  const STOCK_FILE = [
    "SYMBOL, SERIES, DATE1, PREV_CLOSE, OPEN_PRICE, HIGH_PRICE, LOW_PRICE, LAST_PRICE, CLOSE_PRICE, AVG_PRICE",
    "TCS, EQ, 05-Jan-2027, 3400.00, 3410.00, 3520.00, 3400.00, 3500.00, 3501.25, 3480.00",
    "TCS, N1, 05-Jan-2027, 1000.00, 1000.00, 1000.00, 1000.00, 1000.00, 1000.00, 1000.00",
  ].join("\n");

  it("reads both published files", () => {
    expect([...parseNavFile(NAV_FILE).values()]).toEqual([
      { code: "122639", name: "Parag Parikh Flexi Cap Fund - Direct Plan - Growth", nav: 100, date: "2027-01-05" },
    ]);
    const older = "Scheme Code;ISIN 1;ISIN 2;Scheme Name;Net Asset Value;Date\n1;-;-;Fund - Direct - Growth;12.5;05-Jan-2027";
    expect(parseNavFile(older).get("1")).toMatchObject({ name: "Fund - Direct - Growth", nav: 12.5 });
    expect(() => parseNavFile("<html>Blocked</html>")).toThrow();
    expect([...parseStockFile(STOCK_FILE)]).toEqual([["TCS", 3501.25]]);
    expect(() => parseStockFile("<html>Blocked</html>")).toThrow();
  });

  it("values holdings, fills in SIP units and keeps newer prices typed by hand", async () => {
    const fund = await post("/mutual-funds", { familyMemberId, fundName: "PP", amcName: "PPFAS", schemeType: "equity", schemeCode: "122639" });
    await post("/mutual-funds", { familyMemberId, fundName: "Unlinked", amcName: "X", schemeType: "debt" });
    const tx = (body: object) => post(`/mutual-funds/${fund.id}/transactions`, body);
    await tx({ type: "lumpsum", amount: 8000, units: 100, nav: 80, date: "2026-01-05T00:00:00.000Z" });
    await tx({ type: "sip", amount: 5000, date: "2027-01-04T00:00:00.000Z" });
    await tx({ type: "sip", amount: 5000, date: "2026-12-04T00:00:00.000Z" }); // too old for this price
    const stock = (currentPrice: number, companyName: string, tickerSymbol: string) =>
      post("/stocks", { familyMemberId, companyName, tickerSymbol, exchange: "nse", currentPrice });
    const old = await stock(3000, "TCS", "TCS");
    await prisma.stockHolding.update({ where: { id: old.id }, data: { priceUpdatedAt: day("2027-01-01") } });
    await stock(5, "Unlisted", "NOPE");

    const prices = { date: day("2027-01-05"), close: parseStockFile(STOCK_FILE) };
    const result = await applyPrices(userId, parseNavFile(NAV_FILE), prices);
    expect(result).toEqual({
      funds: 1, stocks: 1,
      missing: ["Unlinked: not linked to a scheme", "Unlisted: NOPE is not in NSE's list"],
    });
    const saved = (await get("/mutual-funds")).body.data.find((f: { id: string }) => f.id === fund.id);
    // 100 units + 50 from the SIP at ₹100, plus ₹5,000 still waiting for units
    expect(saved).toMatchObject({ totalUnits: 150, currentValue: 2000000, investedPaise: 1800000 });
    expect((await prisma.stockHolding.findUniqueOrThrow({ where: { id: old.id } })).currentPrice).toBe(350125n);

    await prisma.stockHolding.update({ where: { id: old.id }, data: { currentPrice: 1n, priceUpdatedAt: day("2027-01-06") } });
    await applyPrices(userId, null, prices);
    expect((await prisma.stockHolding.findUniqueOrThrow({ where: { id: old.id } })).currentPrice).toBe(1n);
  });
});
