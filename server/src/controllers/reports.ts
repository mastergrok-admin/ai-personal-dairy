import { z } from "zod";
import type { HouseholdRequest } from "../middleware/household.js";
import { emailConfigured } from "../services/email.js";
import * as svc from "../services/reports.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/errors.js";

const period = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
});

export const monthly = asyncHandler(async (req, res) => {
  const { month, year } = period.parse(req.query);
  res.json({ success: true, data: await svc.getMonthlyReport((req as HouseholdRequest).userId, month, year) });
});

export const monthlyPdf = asyncHandler(async (req, res) => {
  const { month, year } = period.parse(req.query);
  const pdf = await svc.renderReportPdf(await svc.getMonthlyReport((req as HouseholdRequest).userId, month, year));
  res.type("application/pdf").attachment(`findiary-${year}-${String(month).padStart(2, "0")}.pdf`).send(pdf);
});

export const email = asyncHandler(async (req, res) => {
  const { month, year } = period.parse(req.body);
  if (!emailConfigured) throw new AppError("Emails are not set up yet. Download the PDF instead", 501);
  const { actorId, userId } = req as HouseholdRequest;
  if (!(await svc.emailReport(actorId, userId, month, year))) {
    throw new AppError("The email could not be sent. Try again later", 502);
  }
  res.json({ success: true });
});

export const getSettings = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.getReportSettings((req as HouseholdRequest).actorId) });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
  res.json({ success: true, data: await svc.updateReportSettings((req as HouseholdRequest).actorId, enabled) });
});
