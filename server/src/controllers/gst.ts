import { Request, Response } from "express";
import { z } from "zod";
import * as svc from "../services/gst.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { getParam } from "../utils/params.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const fiscalYearSchema = z.string().regex(/^\d{4}-\d{2}$/);

const profileSchema = z.object({
  businessName: z.string().min(1).max(200),
  gstNumber: z.string().max(15).optional(),
  pan: z.string().length(4).optional(), // last 4 characters only
  isComposition: z.boolean().optional(),
});

const entryCreateSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  turnover: z.number().min(0),
  taxableValue: z.number().min(0),
  cgst: z.number().min(0).optional(),
  sgst: z.number().min(0).optional(),
  igst: z.number().min(0).optional(),
  itcClaimed: z.number().min(0).optional(),
  notes: z.string().max(500).optional(),
});

const entryUpdateSchema = entryCreateSchema.partial().omit({ month: true, year: true }).extend({
  filed: z.boolean().optional(),
  filedDate: z.string().datetime().optional(),
});

export const getProfile = asyncHandler(async (req: Request, res: Response) => {
  const profile = await svc.getBusinessProfile((req as AuthenticatedRequest).userId);
  res.json({ success: true, data: profile });
});

export const upsertProfile = asyncHandler(async (req: Request, res: Response) => {
  const parsed = profileSchema.parse(req.body);
  res.json({ success: true, data: await svc.upsertBusinessProfile((req as AuthenticatedRequest).userId, parsed) });
});

export const listEntries = asyncHandler(async (req: Request, res: Response) => {
  const fy = fiscalYearSchema.parse(req.query.fiscalYear);
  res.json({ success: true, data: await svc.listGSTEntries((req as AuthenticatedRequest).userId, fy) });
});

export const createEntry = asyncHandler(async (req: Request, res: Response) => {
  const parsed = entryCreateSchema.parse(req.body);
  res.status(201).json({ success: true, data: await svc.createGSTEntry((req as AuthenticatedRequest).userId, parsed) });
});

export const updateEntry = asyncHandler(async (req: Request, res: Response) => {
  const parsed = entryUpdateSchema.parse(req.body);
  res.json({ success: true, data: await svc.updateGSTEntry(getParam(req.params.id), (req as AuthenticatedRequest).userId, parsed) });
});

export const deleteEntry = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteGSTEntry(getParam(req.params.id), (req as AuthenticatedRequest).userId);
  res.json({ success: true });
});

export const gstSummary = asyncHandler(async (req: Request, res: Response) => {
  const fy = fiscalYearSchema.parse(req.query.fiscalYear);
  res.json({ success: true, data: await svc.getGSTSummary((req as AuthenticatedRequest).userId, fy) });
});
