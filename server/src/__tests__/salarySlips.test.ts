import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";

const EMAIL = "salary-test@diary.app";
const PASSWORD = "Test1234!";
let cookies: string[];
let memberId: string;
let slipId: string;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await request(app).post("/api/auth/register").send({ name: "Salary Test", email: EMAIL, password: PASSWORD });
  const login = await request(app).post("/api/auth/login").send({ email: EMAIL, password: PASSWORD });
  cookies = [login.headers["set-cookie"]].flat() as string[];
  const mRes = await request(app).post("/api/family-members").set("Cookie", cookies).send({ name: "Self", relationship: "self" });
  memberId = mRes.body.data.id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

describe("Salary Slips API", () => {
  it("POST /api/salary-slips creates a slip", async () => {
    const res = await request(app)
      .post("/api/salary-slips")
      .set("Cookie", cookies)
      .send({ familyMemberId: memberId, month: 4, year: 2025, employerName: "Acme Corp", grossSalary: 80000, pfDeduction: 9600, tdsDeducted: 8000, netTakeHome: 62400 });
    expect(res.status).toBe(201);
    expect(res.body.data.employerName).toBe("Acme Corp");
    slipId = res.body.data.id;
  });

  it("GET /api/salary-slips?fiscalYear=2025-26 filters by FY", async () => {
    const res = await request(app).get("/api/salary-slips?fiscalYear=2025-26").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
  });

  it("GET /api/salary-slips/summary?fiscalYear=2025-26 returns totals", async () => {
    const res = await request(app).get("/api/salary-slips/summary?fiscalYear=2025-26").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.data.totalTdsDeducted).toBe(800000); // ₹8000 in paise
    expect(res.body.data.byMember.length).toBe(1);
  });

  it("DELETE /api/salary-slips/:id soft-deletes", async () => {
    const res = await request(app).delete(`/api/salary-slips/${slipId}`).set("Cookie", cookies);
    expect(res.status).toBe(200);
  });

  it("allows re-adding the same month after deletion and derives take-home", async () => {
    const res = await request(app)
      .post("/api/salary-slips")
      .set("Cookie", cookies)
      .send({ familyMemberId: memberId, month: 4, year: 2025, employerName: "Acme Corp", grossSalary: 80000, pfDeduction: 9600, tdsDeducted: 8000 });
    expect(res.status).toBe(201);
    expect(res.body.data.netTakeHome).toBe(6240000);
  });
});
