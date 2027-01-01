import crypto from "crypto";
import { env } from "../config/env.js";
import { sendDueReminders } from "../services/reminderEmails.js";
import { sendMonthlyReports } from "../services/reports.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError, UnauthorizedError } from "../utils/errors.js";

const digest = (value: string) => crypto.createHash("sha256").update(value).digest();

export const runReminderEmails = asyncHandler(async (req, res) => {
  if (!env.CRON_SECRET) throw new AppError("Scheduled jobs are not configured", 503);
  const given = req.get("authorization") ?? "";
  if (!crypto.timingSafeEqual(digest(given), digest(`Bearer ${env.CRON_SECRET}`))) {
    throw new UnauthorizedError();
  }
  const reminders = await sendDueReminders();
  const reports = await sendMonthlyReports();
  const result = { ...reminders, failed: reminders.failed + reports.failed, reports: reports.sent };
  // A failure status makes the scheduler retry; people already emailed are not emailed again
  res.status(result.failed > 0 ? 502 : 200).json({ success: result.failed === 0, data: result });
});
