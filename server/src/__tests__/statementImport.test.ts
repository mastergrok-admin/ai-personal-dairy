import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";

const EMAIL = "statement-import-test@diary.app";
const PASSWORD = "Test1234!";
let cookies: string[];
let familyMemberId: string;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name: "Import Test", email: EMAIL, password: PASSWORD });
  cookies = [res.headers["set-cookie"]].flat() as string[];
  const member = await request(app)
    .post("/api/family-members")
    .set("Cookie", cookies)
    .send({ name: "Me", relationship: "self" });
  familyMemberId = member.body.data.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

const post = (body: object) =>
  request(app).post("/api/statement-import").set("Cookie", cookies).send(body);
const fare = { date: "2026-12-05", description: "METRO", amount: 20.5, category: "transport" };
const salary = { date: "2026-12-01", amount: 50000, source: "salary" };

describe("Statement import API", () => {
  it("requires sign-in", async () => {
    expect((await request(app).post("/api/statement-import").send({})).status).toBe(401);
  });

  it("saves expenses and adds up income per source and month", async () => {
    const res = await post({ familyMemberId, expenses: [fare, fare], income: [salary, { ...salary, amount: 1000 }] });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual({ expensesCreated: 2, expensesSkipped: 0, incomeCreated: 1, incomeSkipped: [] });
    const income = await prisma.income.findFirstOrThrow({ where: { familyMemberId } });
    expect(income).toMatchObject({ amount: 5100000n, month: 12, year: 2026, fiscalYear: "2026-27" });
  });

  it("does not duplicate rows when the same statement is imported again", async () => {
    const res = await post({ familyMemberId, expenses: [fare, fare, fare], income: [salary] });
    expect(res.body.data).toEqual({
      expensesCreated: 1,
      expensesSkipped: 2,
      incomeCreated: 0,
      incomeSkipped: [{ source: "salary", month: 12, year: 2026 }],
    });
    const income = await prisma.income.findFirstOrThrow({ where: { familyMemberId } });
    expect(income.amount).toBe(5100000n);
  });

  it("accepts a full-size statement", async () => {
    const expenses = Array.from({ length: 2000 }, (_, i) => ({ ...fare, description: `${i} ${"x".repeat(190)}` }));
    const res = await post({ familyMemberId, expenses, income: [] });
    expect(res.status).toBe(201);
    expect(res.body.data.expensesCreated).toBe(2000);
  });

  it("rejects empty imports and unknown family members", async () => {
    expect((await post({ familyMemberId, expenses: [], income: [] })).status).toBe(400);
    expect((await post({ familyMemberId: "missing", expenses: [fare], income: [] })).status).toBe(404);
  });
});
