import { z } from "zod";
import { EXPENSE_CATEGORY_LABELS, INCOME_SOURCE_LABELS, type ExpenseCategory, type IncomeSource } from "@diary/shared";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import * as svc from "../services/recurring.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { getParam } from "../utils/params.js";
import { dateString } from "../utils/validation.js";

const keysOf = <K extends string>(labels: Record<K, string>) => Object.keys(labels) as [K, ...K[]];

const createSchema = z
  .object({
    familyMemberId: z.string().min(1),
    kind: z.enum(["expense", "income", "sip"]),
    expenseCategory: z.enum(keysOf<ExpenseCategory>(EXPENSE_CATEGORY_LABELS)).optional(),
    incomeSource: z.enum(keysOf<IncomeSource>(INCOME_SOURCE_LABELS)).optional(),
    fundId: z.string().optional(),
    amount: z.number().positive(),
    description: z.string().max(200).optional(),
    everyMonths: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12)]),
    nextDate: dateString,
    endDate: dateString.nullable().optional(),
  })
  .refine((d) => d.kind !== "expense" || d.expenseCategory, "Choose a category")
  .refine((d) => d.kind !== "income" || d.incomeSource, "Choose a source");

const updateSchema = z.object({
  amount: z.number().positive().optional(),
  description: z.string().max(200).optional(),
  endDate: dateString.nullable().optional(),
  isActive: z.boolean().optional(),
});

const userId = (req: unknown) => (req as AuthenticatedRequest).userId;

export const list = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await svc.listRecurring(userId(req)) });
});

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ success: true, data: await svc.createRecurring(userId(req), createSchema.parse(req.body)) });
});

export const update = asyncHandler(async (req, res) => {
  const data = updateSchema.parse(req.body);
  res.json({ success: true, data: await svc.updateRecurring(getParam(req.params.id), userId(req), data) });
});

export const remove = asyncHandler(async (req, res) => {
  await svc.deleteRecurring(getParam(req.params.id), userId(req));
  res.json({ success: true });
});
