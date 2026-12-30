import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import app from "../app.js";
import { prisma } from "../models/prisma.js";

const PASSWORD = "Test1234!";
const OWNER = "regression-owner@diary.app";
const OTHER = "regression-other@diary.app";
const INVITED = "regression-invited@diary.app";
const EMAILS = [OWNER, OTHER, INVITED];
const DATE = "2026-01-01T00:00:00.000Z";
const LATER = "2031-01-01T00:00:00.000Z";

interface Session {
  id: string;
  cookies: string[];
  memberId: string;
}

let owner: Session;
let other: Session;

async function cleanUp() {
  await prisma.invite.deleteMany({ where: { email: { in: EMAILS } } });
  await prisma.user.deleteMany({ where: { email: { in: EMAILS } } });
}

async function signUp(email: string): Promise<Session> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name: email, email, password: PASSWORD });
  const cookies = [res.headers["set-cookie"]].flat() as string[];
  const member = await request(app)
    .post("/api/family-members")
    .set("Cookie", cookies)
    .send({ name: `${email} member`, relationship: "spouse" });
  return { id: res.body.data.user.id, cookies, memberId: member.body.data.id };
}

function send(session: Session, method: "post" | "put" | "delete", path: string, body: object = {}) {
  return request(app)[method](path).set("Cookie", session.cookies).send(body);
}

beforeAll(async () => {
  await cleanUp();
  owner = await signUp(OWNER);
  other = await signUp(OTHER);
});

afterAll(cleanUp);

describe("Unknown ids return 404", () => {
  it.each([
    ["put", "/api/income/missing", { amount: 1 }],
    ["delete", "/api/income/missing", {}],
    ["put", "/api/expenses/missing", { amount: 1 }],
    ["delete", "/api/expenses/missing", {}],
    ["put", "/api/lending/missing", { notes: "x" }],
    ["delete", "/api/lending/missing", {}],
    ["post", "/api/lending/missing/repayments", { amount: 1, date: DATE }],
    ["delete", "/api/lending/missing/repayments/missing", {}],
    ["post", "/api/mutual-funds/missing/transactions", { type: "sip", amount: 1, date: DATE }],
  ] as const)("%s %s", async (method, path, body) => {
    const res = await send(owner, method, path, body).timeout(3000);
    expect(res.status).toBe(404);
  });
});

describe("Records cannot reference another user's data", () => {
  const cases: [string, object][] = [
    ["bank-accounts", { bankName: "B", accountType: "savings", accountNumberLast4: "1234", balance: 1 }],
    ["credit-cards", { bankName: "B", cardName: "C", cardNumberLast4: "1234", creditLimit: 1, currentDue: 0, minimumDue: 0, dueDate: 1, billingCycleDate: 1 }],
    ["loans", { lenderName: "L", loanType: "car", principalAmount: 1, outstandingAmount: 1, emiAmount: 1, interestRate: 1, tenureMonths: 1, startDate: DATE, emiDueDate: 1 }],
    ["income", { source: "salary", amount: 1, month: 1, year: 2026 }],
    ["expenses", { category: "fuel", amount: 1, date: DATE }],
    ["mutual-funds", { fundName: "F", amcName: "A", schemeType: "equity" }],
    ["ppf", { bankOrPostOffice: "B", openingDate: DATE, maturityDate: LATER }],
    ["epf", { employerName: "E" }],
    ["nps", { tier: "tier1" }],
    ["post-office-schemes", { schemeType: "nsc", amount: 1, interestRate: 7, purchaseDate: DATE, maturityDate: LATER, maturityAmount: 2 }],
    ["sgb", { seriesName: "S", units: 1, issuePrice: 1, issueDate: DATE, maturityDate: LATER }],
    ["chit-funds", { organizerName: "O", totalValue: 1, monthlyContrib: 1, durationMonths: 1, startDate: DATE, endDate: LATER }],
    ["gold", { description: "G", weightGrams: 1, purity: "k22", currentPricePerGram: 1 }],
    ["properties", { propertyType: "plot", description: "P", areaValue: 1, currentValue: 1 }],
    ["insurance", { insuranceType: "term_life", insurerName: "I", sumAssured: 1, premiumAmount: 1, premiumFrequency: "annual", startDate: DATE, renewalDate: LATER }],
    ["vehicles", { vehicleType: "car", make: "M", model: "M", yearOfManufacture: 2020, fuelType: "petrol" }],
  ];

  it.each(cases)("POST /api/%s checks the family member", async (path, body) => {
    const own = await send(other, "post", `/api/${path}`, { ...body, familyMemberId: other.memberId });
    expect(own.status).toBe(201);
    const foreign = await send(other, "post", `/api/${path}`, { ...body, familyMemberId: owner.memberId });
    expect(foreign.status).toBe(404);
  });

  it("vehicles cannot expose another user's loan or insurance", async () => {
    const loan = await send(owner, "post", "/api/loans", { ...cases[2][1], familyMemberId: owner.memberId });
    const policy = await send(owner, "post", "/api/insurance", { ...cases[14][1], familyMemberId: owner.memberId });
    const vehicle = { ...cases[15][1], familyMemberId: other.memberId };
    for (const link of [{ linkedLoanId: loan.body.data.id }, { insurancePolicyId: policy.body.data.id }]) {
      const created = await send(other, "post", "/api/vehicles", { ...vehicle, ...link });
      expect(created.status).toBe(404);
    }
    const mine = await send(other, "post", "/api/vehicles", vehicle);
    const updated = await send(other, "put", `/api/vehicles/${mine.body.data.id}`, { linkedLoanId: loan.body.data.id });
    expect(updated.status).toBe(404);
  });

  it("fixed deposits cannot attach to another user's bank account", async () => {
    const account = await send(owner, "post", "/api/bank-accounts", { ...cases[0][1], familyMemberId: owner.memberId });
    const res = await send(other, "post", "/api/fixed-deposits", {
      bankAccountId: account.body.data.id, principalAmount: 1000, interestRate: 7, startDate: "2026-01-01", maturityDate: "2027-01-01",
    });
    expect(res.status).toBe(404);
  });
});

describe("Invalid input returns 4xx, not 500", () => {
  it("rejects malformed dates", async () => {
    const reminder = await send(owner, "post", "/api/reminders", { title: "T", frequency: "once", dueDate: "not-a-date" });
    expect(reminder.status).toBe(400);
    const loan = await send(owner, "post", "/api/loans", {
      familyMemberId: owner.memberId, lenderName: "L", loanType: "car", principalAmount: 1, outstandingAmount: 1,
      emiAmount: 1, interestRate: 1, tenureMonths: 1, startDate: "not-a-date", emiDueDate: 1,
    });
    expect(loan.status).toBe(400);
  });

  it("rejects a fractional recurring day", async () => {
    const res = await send(owner, "post", "/api/reminders", { title: "T", frequency: "monthly", recurringDay: 1.5 });
    expect(res.status).toBe(400);
  });

  it("refuses to delete a family member who still has records", async () => {
    const member = await send(owner, "post", "/api/family-members", { name: "Has gold", relationship: "child" });
    const familyMemberId = member.body.data.id;
    await send(owner, "post", "/api/gold", { familyMemberId, description: "G", weightGrams: 1, purity: "k22", currentPricePerGram: 1 });
    const res = await send(owner, "delete", `/api/family-members/${familyMemberId}`);
    expect(res.status).toBe(409);
  });
});

describe("Invites and sessions", () => {
  async function invite(expiresAt: Date) {
    await prisma.invite.deleteMany({ where: { email: INVITED } });
    await prisma.user.deleteMany({ where: { email: INVITED } });
    const role = await prisma.role.findUniqueOrThrow({ where: { name: "Admin" } });
    return prisma.invite.create({
      data: { email: INVITED, token: `regression-${expiresAt.getTime()}`, roleId: role.id, invitedById: owner.id, expiresAt },
    });
  }
  const future = () => new Date(Date.now() + 86_400_000);
  const past = () => new Date(Date.now() - 86_400_000);
  const register = (email: string, inviteToken: string) =>
    request(app).post("/api/auth/register").send({ name: "I", email, password: PASSWORD, inviteToken });
  const roleNames = (res: request.Response) => res.body.data.roles.map((r: { name: string }) => r.name);

  it("grants the invited role to the invited email", async () => {
    const { id, token } = await invite(future());
    const res = await register(INVITED, token);
    expect(res.status).toBe(201);
    expect(roleNames(res)).toContain("Admin");
    expect((await prisma.invite.findUniqueOrThrow({ where: { id } })).status).toBe("accepted");
  });

  it("does not grant the role to a different email", async () => {
    const { token } = await invite(future());
    await prisma.user.deleteMany({ where: { email: "regression-stranger@diary.app" } });
    const res = await register("regression-stranger@diary.app", token);
    await prisma.user.deleteMany({ where: { email: "regression-stranger@diary.app" } });
    expect(res.status).toBe(400);
  });

  it("does not honour an expired invite", async () => {
    const { token } = await invite(past());
    const res = await register(INVITED, token);
    expect(res.status).toBe(400);
  });

  it("allows a new invite once the previous one has expired", async () => {
    await invite(past());
    const { createInvite } = await import("../services/invites.js");
    await expect(createInvite(owner.id, INVITED, undefined, true)).resolves.toMatchObject({ status: "pending" });
  });

  it("does not refresh a deactivated user's session", async () => {
    await prisma.user.update({ where: { id: other.id }, data: { isActive: false } });
    const res = await request(app).post("/api/auth/refresh").set("Cookie", other.cookies);
    expect(res.status).toBe(401);
  });
});
