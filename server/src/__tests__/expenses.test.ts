import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";

const EMAIL = "expense-test@diary.app";
const PASSWORD = "Test1234!";
let token = "";
let memberId = "";

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await request(app).post("/api/auth/register").send({ name: "Test", email: EMAIL, password: PASSWORD });
  const res = await request(app).post("/api/auth/login").send({ email: EMAIL, password: PASSWORD });
  const cookies = res.headers["set-cookie"] as unknown as string[] | undefined;
  token = cookies?.find((c: string) => c.startsWith("access_token"))?.split(";")[0].split("=")[1] ?? "";
  const mRes = await request(app).post("/api/family-members").set("Cookie", `access_token=${token}`).send({ name: "Self", relationship: "self" });
  memberId = mRes.body.data.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

describe("Expenses API", () => {
  it("POST /api/expenses creates an expense", async () => {
    const res = await request(app)
      .post("/api/expenses")
      .set("Cookie", `access_token=${token}`)
      .send({ familyMemberId: memberId, category: "groceries", amount: 1500, date: "2026-03-15T00:00:00.000Z" });
    expect(res.status).toBe(201);
    expect(res.body.data.category).toBe("groceries");
    expect(Number(res.body.data.amount)).toBe(150000);
  });

  it("GET /api/expenses?month=3&year=2026 filters by month", async () => {
    const res = await request(app).get("/api/expenses?month=3&year=2026").set("Cookie", `access_token=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it("GET /api/expenses/summary returns category totals", async () => {
    const res = await request(app).get("/api/expenses/summary?month=3&year=2026").set("Cookie", `access_token=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.byCategory.groceries).toBeGreaterThan(0);
  });

  it("compares a month in progress with the same days of the previous month", async () => {
    const add = (category: string, amount: number, date: string) =>
      request(app)
        .post("/api/expenses")
        .set("Cookie", `access_token=${token}`)
        .send({ familyMemberId: memberId, category, amount, date: `${date}T00:00:00.000Z` });
    await add("fuel", 100, "2026-12-01");
    await add("fuel", 200, "2026-12-31");
    await add("rent", 900, "2026-07-31"); // outside the six-month trend
    await add("fuel", 50, "2027-01-01");
    await add("medical", 70, "2027-01-31");

    const res = await request(app)
      .get("/api/expenses/summary?month=1&year=2027&throughDay=5")
      .set("Cookie", `access_token=${token}`);
    const { totalPaise, byCategory, daily, previous, trend } = res.body.data;
    expect(totalPaise).toBe(12000);
    expect(byCategory).toEqual({ fuel: 5000, medical: 7000 });
    expect(daily).toHaveLength(31);
    expect([daily[0], daily[30]]).toEqual([5000, 7000]);
    expect(previous).toEqual({ month: 12, year: 2026, totalPaise: 10000, byCategory: { fuel: 10000 } });
    expect(trend).toHaveLength(6);
    expect(trend[0]).toMatchObject({ month: 8, year: 2026, totalPaise: 0 });
    expect(trend[4]).toMatchObject({ month: 12, totalPaise: 30000 });
  });

  it("rejects an invalid summary month", async () => {
    const res = await request(app)
      .get("/api/expenses/summary?month=13&year=2026")
      .set("Cookie", `access_token=${token}`);
    expect(res.status).toBe(400);
  });
});
