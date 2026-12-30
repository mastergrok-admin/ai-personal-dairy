import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";

const EMAIL = "docs-test@diary.app";
const PASSWORD = "Test1234!";
let cookies: string[];
let docId: string;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await request(app).post("/api/auth/register").send({ name: "Docs Test", email: EMAIL, password: PASSWORD });
  const login = await request(app).post("/api/auth/login").send({ email: EMAIL, password: PASSWORD });
  cookies = [login.headers["set-cookie"]].flat() as string[];
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

describe("Documents API", () => {
  it("POST /api/documents creates a document record", async () => {
    const res = await request(app)
      .post("/api/documents")
      .set("Cookie", cookies)
      .send({
        documentType: "passport",
        name: "My Passport",
        referenceNumber: "A1234567",
        expiryDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
        physicalLocation: "Top drawer",
      });
    expect(res.status).toBe(201);
    expect(res.body.data.expiringSoon).toBe(true);   // < 60 days
    expect(typeof res.body.data.daysUntilExpiry).toBe("number");
    docId = res.body.data.id;
  });

  it("GET /api/documents returns list with expiry flags", async () => {
    const res = await request(app).get("/api/documents").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.data[0]).toHaveProperty("expiringSoon");
    expect(res.body.data[0]).toHaveProperty("daysUntilExpiry");
  });

  it("GET /api/documents?type=passport filters by type", async () => {
    const res = await request(app).get("/api/documents?type=passport").set("Cookie", cookies);
    expect(res.status).toBe(200);
    expect(res.body.data.every((d: any) => d.documentType === "passport")).toBe(true);
  });

  it("DELETE /api/documents/:id soft-deletes", async () => {
    const res = await request(app).delete(`/api/documents/${docId}`).set("Cookie", cookies);
    expect(res.status).toBe(200);
  });

  it("separates expired from expiring soon", async () => {
    const res = await request(app)
      .post("/api/documents")
      .set("Cookie", cookies)
      .send({ documentType: "puc_certificate", name: "PUC", expiryDate: "2020-01-01T00:00:00.000Z" });
    expect(res.body.data.expired).toBe(true);
    expect(res.body.data.expiringSoon).toBe(false);
  });
});
