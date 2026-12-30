import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";
import { replayTransactions } from "../services/stocks.js";

const EMAIL = "stocks-test@diary.app";
const PASSWORD = "Test1234!";
let cookies: string[];
let memberId: string;
let holdingId: string;
let txId: string;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await request(app).post("/api/auth/register").send({ name: "Stocks Test", email: EMAIL, password: PASSWORD });
  const login = await request(app).post("/api/auth/login").send({ email: EMAIL, password: PASSWORD });
  cookies = [login.headers["set-cookie"]].flat() as string[];
  const mRes = await request(app).post("/api/family-members").set("Cookie", cookies).send({ name: "Self", relationship: "self" });
  memberId = mRes.body.data.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

describe("Stocks API", () => {
  it("POST /api/stocks creates a holding", async () => {
    const res = await request(app)
      .post("/api/stocks")
      .set("Cookie", cookies)
      .send({ familyMemberId: memberId, companyName: "TCS", tickerSymbol: "TCS", exchange: "nse", currentPrice: 3500 });
    expect(res.status).toBe(201);
    expect(res.body.data.tickerSymbol).toBe("TCS");
    expect(res.body.data.totalUnits).toBe(0);
    holdingId = res.body.data.id;
  });

  it("POST /api/stocks/:id/transactions adds a buy", async () => {
    const res = await request(app)
      .post(`/api/stocks/${holdingId}/transactions`)
      .set("Cookie", cookies)
      .send({ type: "buy", quantity: 10, price: 3400, date: "2025-06-01T00:00:00.000Z" });
    expect(res.status).toBe(201);
    txId = res.body.data.id;
  });

  it("GET /api/stocks returns computed P&L", async () => {
    const res = await request(app).get("/api/stocks").set("Cookie", cookies);
    expect(res.status).toBe(200);
    const holding = res.body.data[0];
    expect(holding.totalUnits).toBe(10);
    expect(holding.avgBuyPrice).toBe(340000); // ₹3400 in paise
    expect(holding.investedValue).toBe(3400000); // 10 * ₹3400 in paise
    expect(holding.currentValue).toBe(3500000);  // 10 * ₹3500 in paise
    expect(holding.unrealizedPL).toBe(100000);   // ₹1000 in paise
    expect(holding.unrealizedPLPercent).toBeCloseTo(2.94, 1);
  });

  it("GET /api/stocks/summary returns portfolio totals", async () => {
    const res = await request(app).get("/api/stocks/summary").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.data.holdingsCount).toBe(1);
    expect(res.body.data.totalUnrealizedPL).toBe(100000);
  });

  it("rejects selling more than is held", async () => {
    const res = await request(app)
      .post(`/api/stocks/${holdingId}/transactions`)
      .set("Cookie", cookies)
      .send({ type: "sell", quantity: 11, price: 3600, date: "2025-07-01T00:00:00.000Z" });
    expect(res.status).toBe(400);
  });

  it("includes stocks in net worth", async () => {
    const res = await request(app).get("/api/dashboard/net-worth").set("Cookie", cookies);
    expect(res.body.data.assets.investments).toBe(3500000);
  });

  it("rejects another user's family member", async () => {
    const res = await request(app)
      .post("/api/stocks")
      .set("Cookie", cookies)
      .send({ familyMemberId: "not-mine", companyName: "X", tickerSymbol: "X", exchange: "nse", currentPrice: 1 });
    expect(res.status).toBe(404);
  });

  it("DELETE /api/stocks/:id/transactions/:txId removes transaction", async () => {
    const res = await request(app)
      .delete(`/api/stocks/${holdingId}/transactions/${txId}`)
      .set("Cookie", cookies);
    expect(res.status).toBe(200);
  });

  it("DELETE /api/stocks/:id soft-deletes holding", async () => {
    const res = await request(app).delete(`/api/stocks/${holdingId}`).set("Cookie", cookies);
    expect(res.status).toBe(200);
    const list = await request(app).get("/api/stocks").set("Cookie", cookies);
    expect(list.body.data.find((h: any) => h.id === holdingId)).toBeUndefined();
  });
});

describe("replayTransactions", () => {
  const tx = (type: "buy" | "sell" | "bonus" | "split" | "dividend", quantity: number, price: number, day: number) => ({
    type,
    quantity,
    price: BigInt(price),
    brokerage: 0n,
    date: new Date(Date.UTC(2025, 0, day)),
    createdAt: new Date(Date.UTC(2025, 0, day)),
  });

  it("keeps total cost unchanged through bonuses and splits", () => {
    const r = replayTransactions([tx("buy", 10, 1000, 1), tx("bonus", 10, 0, 2), tx("split", 5, 0, 3)]);
    expect(r.totalUnits).toBe(100);
    expect(r.investedValue).toBe(10000);
    expect(r.avgBuyPrice).toBe(100);
  });

  it("books realized profit at average cost and restarts after a full exit", () => {
    const r = replayTransactions([
      tx("buy", 10, 1000, 1), tx("buy", 10, 2000, 2), tx("sell", 20, 1800, 3), tx("buy", 5, 3000, 4),
    ]);
    expect(r.realizedPL).toBe(6000);
    expect(r.avgBuyPrice).toBe(3000);
    expect(r.investedValue).toBe(15000);
  });

  it("flags a sale dated before the purchase", () => {
    expect(replayTransactions([tx("buy", 5, 100, 5), tx("sell", 5, 100, 1)]).oversold).toBe(true);
  });
});
