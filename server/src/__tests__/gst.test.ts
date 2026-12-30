import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";

const EMAIL = "gst-test@diary.app";
const PASSWORD = "Test1234!";
let cookies: string[];
let entryId: string;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await request(app).post("/api/auth/register").send({ name: "GST Test", email: EMAIL, password: PASSWORD });
  const login = await request(app).post("/api/auth/login").send({ email: EMAIL, password: PASSWORD });
  cookies = [login.headers["set-cookie"]].flat() as string[];
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

describe("GST API", () => {
  it("PUT /api/gst/profile upserts business profile", async () => {
    const res = await request(app)
      .put("/api/gst/profile")
      .set("Cookie", cookies)
      .send({ businessName: "My Shop", gstNumber: "29AABCU9603R1ZP" });
    expect(res.status).toBe(200);
    expect(res.body.data.businessName).toBe("My Shop");
  });

  it("POST /api/gst/entries creates a GST entry", async () => {
    const res = await request(app)
      .post("/api/gst/entries")
      .set("Cookie", cookies)
      .send({ month: 4, year: 2025, turnover: 500000, taxableValue: 450000, cgst: 40500, sgst: 40500, itcClaimed: 1000 });
    expect(res.status).toBe(201);
    expect(res.body.data.month).toBe(4);
    expect(res.body.data.netGstPayable).toBe(8000000); // (40500 + 40500 - 1000) in paise
    entryId = res.body.data.id;
  });

  it("PUT /api/gst/entries/:id marks as filed", async () => {
    const res = await request(app)
      .put(`/api/gst/entries/${entryId}`)
      .set("Cookie", cookies)
      .send({ filed: true, filedDate: "2025-05-20T00:00:00.000Z" });
    expect(res.status).toBe(200);
    expect(res.body.data.filed).toBe(true);
  });

  it("GET /api/gst/summary returns annual totals", async () => {
    const res = await request(app).get("/api/gst/summary?fiscalYear=2025-26").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.data.monthsFiled).toBe(1);
    expect(res.body.data.totalTurnover).toBeGreaterThan(0);
  });

  it("rejects a duplicate month with 409", async () => {
    const res = await request(app)
      .post("/api/gst/entries")
      .set("Cookie", cookies)
      .send({ month: 4, year: 2025, turnover: 1, taxableValue: 1 });
    expect(res.status).toBe(409);
  });

  it("recomputes net payable on update, never below zero", async () => {
    const res = await request(app)
      .put(`/api/gst/entries/${entryId}`)
      .set("Cookie", cookies)
      .send({ itcClaimed: 100000, filed: false });
    expect(res.body.data.netGstPayable).toBe(0);
    expect(res.body.data.filedDate).toBeNull();
  });
});
