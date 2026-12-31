import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import request from "supertest";

process.env.CRON_SECRET = "test-cron-secret";
const sendReminderEmail = vi.hoisted(() => vi.fn());
vi.mock("../services/email.js", async (original) => ({
  ...(await original<typeof import("../services/email.js")>()),
  sendReminderEmail,
}));

const { default: app } = await import("../app.js");
const { prisma } = await import("../models/prisma.js");
const { getItemsToAnnounce, sendDueReminders } = await import("../services/reminderEmails.js");

const EMAIL = "reminder-email-test@diary.app";
const utc = (text: string) => new Date(`${text}T02:17:00.000Z`);
let cookies: string[];
let userId: string;

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  const res = await request(app)
    .post("/api/auth/register")
    .send({ name: "Reminder <b>Test</b>", email: EMAIL, password: "Test1234!" });
  cookies = [res.headers["set-cookie"]].flat() as string[];
  userId = res.body.data.user.id;
  await prisma.reminder.create({
    data: { userId, type: "custom", title: "Society dues", frequency: "once", dueDate: new Date("2030-03-02") },
  });
});

beforeEach(() => {
  sendReminderEmail.mockReset();
  sendReminderEmail.mockResolvedValue(true);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

const putSettings = (body: object) =>
  request(app).put("/api/reminders/email-settings").set("Cookie", cookies).send(body);

describe("Email reminder settings", () => {
  it("needs a verified email address", async () => {
    expect((await putSettings({ enabled: true, daysBefore: 3 })).status).toBe(400);
    await prisma.user.update({ where: { id: userId }, data: { emailVerified: true } });
    const res = await putSettings({ enabled: true, daysBefore: 3 });
    expect(res.body.data).toEqual({ email: EMAIL, emailVerified: true, enabled: true, daysBefore: 3 });
  });

  it("rejects an unreasonable notice period", async () => {
    expect((await putSettings({ enabled: true, daysBefore: 60 })).status).toBe(400);
  });
});

describe("Choosing what to email", () => {
  const titles = async (today: string, lastRun: string | null) =>
    (await getItemsToAnnounce(userId, new Date(today), 3, lastRun ? new Date(lastRun) : null)).map((i) => i.title);

  it("announces ahead of time, across a month end, and again on the day", async () => {
    expect(await titles("2030-02-26", "2030-02-25")).toEqual([]);
    expect(await titles("2030-02-27", "2030-02-26")).toEqual(["Society dues"]);
    expect(await titles("2030-02-28", "2030-02-27")).toEqual([]);
    expect(await titles("2030-03-02", "2030-03-01")).toEqual(["Society dues"]);
  });

  it("catches up after a missed run and on the first run", async () => {
    expect(await titles("2030-02-28", "2030-02-26")).toEqual(["Society dues"]);
    expect(await titles("2030-03-01", null)).toEqual(["Society dues"]);
  });

  it("leaves out an EMI already marked as paid", async () => {
    const member = await prisma.familyMember.create({ data: { userId, name: "Me", relationship: "self" } });
    const loan = await prisma.loan.create({
      data: {
        userId, familyMemberId: member.id, lenderName: "SBI", loanType: "home", principalAmount: 100n, outstandingAmount: 100n,
        emiAmount: 10n, interestRate: 8, tenureMonths: 120, startDate: new Date("2029-01-01"), emiDueDate: 10,
      },
    });
    expect(await titles("2030-03-10", "2030-03-09")).toEqual(["SBI EMI"]);
    await prisma.loan.update({ where: { id: loan.id }, data: { lastEmiPaidOn: new Date("2030-03-05") } });
    expect(await titles("2030-03-10", "2030-03-09")).toEqual([]);
    await prisma.loan.delete({ where: { id: loan.id } });
  });
});

describe("Sending", () => {
  it("emails once a day and tries again after a failure", async () => {
    await prisma.user.update({ where: { id: userId }, data: { remindersEmailedOn: null } });
    sendReminderEmail.mockResolvedValueOnce(false);
    expect((await sendDueReminders(utc("2030-02-27"))).failed).toBe(1);
    await sendDueReminders(utc("2030-02-27"));
    await sendDueReminders(utc("2030-02-27"));
    expect(sendReminderEmail).toHaveBeenCalledTimes(2);
  });

  it("only runs with the right secret", async () => {
    const run = (secret: string) =>
      request(app).post("/api/cron/reminder-emails").set("Authorization", `Bearer ${secret}`);
    expect((await run("wrong")).status).toBe(401);
    expect((await run("test-cron-secret")).status).toBe(200);
  });

  it("escapes names and titles in the email", async () => {
    const { reminderEmailHtml } = await import("../templates/email.js");
    const html = reminderEmailHtml("<b>MG</b>", [{ title: "<img src=x>", when: "Today", amount: null }], "https://app");
    expect(html).not.toMatch(/<b>MG|<img/);
  });
});
