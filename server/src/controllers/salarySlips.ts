import { Request, Response } from "express";
import { z } from "zod";
import * as svc from "../services/salarySlips.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { getParam } from "../utils/params.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const fiscalYearSchema = z.string().regex(/^\d{4}-\d{2}$/);

const createSchema = z.object({
  familyMemberId: z.string().min(1),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  employerName: z.string().min(1).max(200),
  grossSalary: z.number().min(0),
  basic: z.number().min(0).optional(),
  hra: z.number().min(0).optional(),
  specialAllow: z.number().min(0).optional(),
  otherAllow: z.number().min(0).optional(),
  pfDeduction: z.number().min(0).optional(),
  professionalTax: z.number().min(0).optional(),
  tdsDeducted: z.number().min(0).optional(),
  otherDeductions: z.number().min(0).optional(),
  netTakeHome: z.number().min(0).optional(), // defaults to gross minus deductions
});

const updateSchema = createSchema.partial().omit({ familyMemberId: true, month: true, year: true });

export const list = asyncHandler(async (req: Request, res: Response) => {
  const fy = fiscalYearSchema.optional().parse(req.query.fiscalYear);
  res.json({ success: true, data: await svc.listSalarySlips((req as AuthenticatedRequest).userId, fy) });
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const parsed = createSchema.parse(req.body);
  res.status(201).json({ success: true, data: await svc.createSalarySlip((req as AuthenticatedRequest).userId, parsed) });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const parsed = updateSchema.parse(req.body);
  res.json({ success: true, data: await svc.updateSalarySlip(getParam(req.params.id), (req as AuthenticatedRequest).userId, parsed) });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteSalarySlip(getParam(req.params.id), (req as AuthenticatedRequest).userId);
  res.json({ success: true });
});

export const slipSummary = asyncHandler(async (req: Request, res: Response) => {
  const fy = fiscalYearSchema.parse(req.query.fiscalYear);
  res.json({ success: true, data: await svc.getSalarySlipSummary((req as AuthenticatedRequest).userId, fy) });
});
