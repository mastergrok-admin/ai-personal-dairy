import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import { prisma } from "../models/prisma.js";

const sendPasswordResetEmail = vi.hoisted(() => vi.fn());
vi.mock("../services/email.js", async (original) => ({
  ...(await original<typeof import("../services/email.js")>()),
  emailConfigured: true,
  sendPasswordResetEmail,
}));

const { default: app } = await import("../app.js");

const EMAIL = "passwords-test@diary.app";
const FIRST = "First-pass1";
const SECOND = "Second-pass2";
const THIRD = "Third-pass3";

const login = (password: string) => request(app).post("/api/auth/login").send({ email: EMAIL, password });
const cookiesOf = (res: request.Response) => [res.headers["set-cookie"]].flat() as string[];

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await request(app).post("/api/auth/register").send({ name: "Pass", email: EMAIL, password: FIRST });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

describe("Change password", () => {
  const change = (cookies: string[], currentPassword: string, newPassword: string) =>
    request(app).post("/api/auth/change-password").set("Cookie", cookies).send({ currentPassword, newPassword });

  it("requires sign-in, the current password and a long enough new one", async () => {
    expect((await change([], FIRST, SECOND)).status).toBe(401);
    const cookies = cookiesOf(await login(FIRST));
    expect((await change(cookies, "wrong", SECOND)).status).toBe(400);
    expect((await change(cookies, FIRST, "short")).status).toBe(400);
    expect((await login(FIRST)).status).toBe(200);
  });

  it("signs out other sessions but keeps this one", async () => {
    const other = cookiesOf(await login(FIRST));
    const res = await change(cookiesOf(await login(FIRST)), FIRST, SECOND);
    expect(res.status).toBe(200);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", other)).status).toBe(401);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", cookiesOf(res))).status).toBe(200);
    expect((await login(FIRST)).status).toBe(401);
    expect((await login(SECOND)).status).toBe(200);
  });
});

describe("Forgot password", () => {
  const forgot = (email: string) => request(app).post("/api/auth/forgot-password").send({ email });
  const reset = (token: string, newPassword: string) =>
    request(app).post("/api/auth/reset-password").send({ token, newPassword });
  let token: string;

  it("answers the same for unknown accounts, without emailing", async () => {
    const res = await forgot("nobody-here@diary.app");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true });
    expect(sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it("emails one link, then waits before sending another", async () => {
    expect((await forgot(EMAIL)).body).toEqual({ success: true });
    await forgot(EMAIL);
    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    token = sendPasswordResetEmail.mock.calls[0][1];
    const stored = await prisma.passwordReset.findFirstOrThrow({ where: { user: { email: EMAIL } } });
    expect(stored.tokenHash).not.toBe(token);
  });

  it("rejects expired links", async () => {
    const where = { user: { email: EMAIL } };
    await prisma.passwordReset.updateMany({ where, data: { expiresAt: new Date(0) } });
    expect((await reset(token, THIRD)).status).toBe(400);
    await prisma.passwordReset.updateMany({ where, data: { expiresAt: new Date(Date.now() + 60_000) } });
  });

  it("sets the new password once", async () => {
    expect((await reset(token, THIRD)).status).toBe(200);
    expect((await login(THIRD)).status).toBe(200);
    expect((await reset(token, FIRST)).status).toBe(400);
  });
});
