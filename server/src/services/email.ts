import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { welcomeEmailHtml, verificationEmailHtml, householdInviteEmailHtml, inviteEmailHtml, monthlyReportEmailHtml, passwordResetEmailHtml, reminderEmailHtml } from "../templates/email.js";

function createTransport() {
  if (!env.SMTP_HOST) {
    return null;
  }

  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
    },
  });
}

const transport = createTransport();

export const emailConfigured = transport !== null;

/** Resolves to false when the email could not be handed to the mail server. */
async function sendMail(
  to: string,
  subject: string,
  html: string,
  attachments?: Array<{ filename: string; content: Buffer }>,
): Promise<boolean> {
  if (!transport) {
    console.log(`[Email] (no SMTP configured) To: ${to} | Subject: ${subject}`);
    return false;
  }

  try {
    await transport.sendMail({
      from: env.SMTP_FROM,
      to,
      subject,
      html,
      attachments,
    });
    return true;
  } catch (error) {
    console.error(`[Email] Failed to send to ${to}:`, error);
    return false;
  }
}

export async function sendWelcomeEmail(user: { name: string; email: string }): Promise<void> {
  await sendMail(user.email, "Welcome to AI Personal Diary", welcomeEmailHtml(user.name));
}

export async function sendVerificationEmail(
  user: { name: string; email: string },
  token: string,
): Promise<void> {
  const verifyUrl = `${env.CLIENT_URL}/auth/verify-email?token=${token}`;
  await sendMail(user.email, "Verify your email — AI Personal Diary", verificationEmailHtml(user.name, verifyUrl));
}

export async function sendPasswordResetEmail(
  user: { name: string; email: string },
  token: string,
): Promise<void> {
  const resetUrl = `${env.CLIENT_URL}/auth/reset-password?token=${token}`;
  await sendMail(user.email, "Reset your FinDiary password", passwordResetEmailHtml(user.name, resetUrl));
}

export async function sendHouseholdInviteEmail(
  ownerName: string,
  email: string,
  link: string,
  role: "editor" | "viewer",
): Promise<void> {
  const subject = `${ownerName.replace(/\s+/g, " ")} shared their finances with you`;
  await sendMail(email, subject, householdInviteEmailHtml(ownerName, link, role));
}

export async function sendMonthlyReportEmail(
  user: { name: string; email: string },
  monthName: string,
  highlights: string[],
  pdf: Buffer,
): Promise<boolean> {
  const html = monthlyReportEmailHtml(user.name, monthName, highlights, `${env.CLIENT_URL}/report`);
  return sendMail(user.email, `Your ${monthName} money report`, html, [
    { filename: `FinDiary ${monthName}.pdf`, content: pdf },
  ]);
}

export async function sendInviteEmail(
  inviterName: string,
  email: string,
  token: string,
  roleName?: string,
): Promise<void> {
  const inviteUrl = `${env.CLIENT_URL}/auth/invite?token=${token}`;
  await sendMail(email, `${inviterName} invited you to AI Personal Diary`, inviteEmailHtml(inviterName, inviteUrl, roleName));
}

const formatDay = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

export async function sendReminderEmail(
  user: { name: string; email: string },
  items: { title: string; date: string; daysLeft: number; amount: number | null }[],
): Promise<boolean> {
  const rows = items.map((i) => ({
    title: i.title,
    when: i.daysLeft === 0 ? "Today" : i.daysLeft === 1 ? "Tomorrow" : `${formatDay(i.date)}, in ${i.daysLeft} days`,
    amount: i.amount === null ? null : `₹${Math.round(i.amount / 100).toLocaleString("en-IN")}`,
  }));
  const subject =
    items.length === 1 ? `Reminder: ${items[0].title.replace(/\s+/g, " ")}` : `${items.length} things due soon`;
  return sendMail(user.email, subject, reminderEmailHtml(user.name, rows, `${env.CLIENT_URL}/reminders`));
}
