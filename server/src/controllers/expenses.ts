import { Request, Response } from "express";
import { z } from "zod";
import * as expenseService from "../services/expenses.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import type { HouseholdRequest } from "../middleware/household.js";
import { getParam } from "../utils/params.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const EXPENSE_CATEGORIES = ["groceries","vegetables_fruits","fuel","transport","school_fees","medical","utilities","internet_mobile","religious","eating_out","clothing","rent","household","other"] as const;

const createSchema = z.object({
  familyMemberId: z.string().min(1),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.number().min(0),
  date: z.string().datetime(),
  description: z.string().max(200).optional(),
});

const updateSchema = createSchema.partial().omit({ familyMemberId: true });

const summaryQuery = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
  throughDay: z.coerce.number().int().min(1).max(31).optional(),
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).userId;
  const { month, year, category } = req.query as Record<string, string | undefined>;
  const data = await expenseService.listExpenses(
    userId,
    month ? parseInt(month) : undefined,
    year ? parseInt(year) : undefined,
    category
  );
  res.json({ success: true, data });
});

export const summary = asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).userId;
  const { month, year, throughDay } = summaryQuery.parse(req.query);
  const data = await expenseService.getExpenseSummary(userId, month, year, throughDay);
  res.json({ success: true, data });
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).userId;
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: parsed.error.message });
  const data = await expenseService.createExpense(userId, parsed.data, (req as HouseholdRequest).actorId);
  res.status(201).json({ success: true, data });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).userId;
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ success: false, error: parsed.error.message });
  const data = await expenseService.updateExpense(getParam(req.params.id), userId, parsed.data);
  res.json({ success: true, data });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as AuthenticatedRequest).userId;
  await expenseService.deleteExpense(getParam(req.params.id), userId);
  res.json({ success: true });
});
