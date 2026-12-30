import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";

const EMAIL = "subs-test@diary.app";
const PASSWORD = "Test1234!";
let cookies: string[];
let subId: string;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await request(app).post("/api/auth/register").send({ name: "Subs Test", email: EMAIL, password: PASSWORD });
  const login = await request(app).post("/api/auth/login").send({ email: EMAIL, password: PASSWORD });
  cookies = [login.headers["set-cookie"]].flat() as string[];
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

describe("Subscriptions API", () => {
  it("POST /api/subscriptions creates a subscription", async () => {
    const res = await request(app)
      .post("/api/subscriptions")
      .set("Cookie", cookies)
      .send({ name: "Netflix", category: "ott", amount: 649, billingCycle: "monthly", nextDueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString() });
    expect(res.status).toBe(201);
    expect(res.body.data.name).toBe("Netflix");
    expect(res.body.data.dueSoon).toBe(true);  // < 3 days
    expect(res.body.data.monthlyEquivalent).toBe(64900); // ₹649 in paise
    subId = res.body.data.id;
  });

  it("GET /api/subscriptions/summary returns spend totals", async () => {
    const res = await request(app).get("/api/subscriptions/summary").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.data.totalMonthlySpend).toBe(64900);
    expect(res.body.data.totalAnnualSpend).toBe(64900 * 12);
    expect(res.body.data.count).toBe(1);
  });

  it("POST /api/subscriptions/:id/renew advances nextDueDate by one month", async () => {
    const before = await request(app).get("/api/subscriptions").set("Cookie", cookies);
    const prevDate = new Date(before.body.data[0].nextDueDate);
    const res = await request(app).post(`/api/subscriptions/${subId}/renew`).set("Cookie", cookies);
    expect(res.status).toBe(200);
    const newDate = new Date(res.body.data.nextDueDate);
    expect(newDate.getUTCMonth()).toBe((prevDate.getUTCMonth() + 1) % 12);
  });

  it("DELETE /api/subscriptions/:id soft-deletes", async () => {
    const res = await request(app).delete(`/api/subscriptions/${subId}`).set("Cookie", cookies);
    expect(res.status).toBe(200);
  });

  it("keeps a month-end due day across short months", async () => {
    const created = await request(app)
      .post("/api/subscriptions")
      .set("Cookie", cookies)
      .send({ name: "Rent", category: "other", amount: 100, billingCycle: "monthly", nextDueDate: "2027-01-31T00:00:00.000Z" });
    const renew = () =>
      request(app).post(`/api/subscriptions/${created.body.data.id}/renew`).set("Cookie", cookies);
    expect((await renew()).body.data.nextDueDate).toBe("2027-02-28T00:00:00.000Z");
    expect((await renew()).body.data.nextDueDate).toBe("2027-03-31T00:00:00.000Z");
  });
});
