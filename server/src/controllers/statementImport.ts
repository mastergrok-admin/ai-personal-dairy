import { ExpenseCategory, IncomeSource } from "@prisma/client";
import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import * as svc from "../services/statementImport.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const MAX_ROWS = 2000;
const day = z.string().date();
const amount = z.number().min(0.01).max(1_000_000_000);

const importSchema = z
  .object({
    familyMemberId: z.string().min(1),
    expenses: z
      .array(
        z.object({
          date: day,
          description: z.string().min(1).max(200),
          amount,
          category: z.nativeEnum(ExpenseCategory),
        }),
      )
      .max(MAX_ROWS),
    income: z.array(z.object({ date: day, amount, source: z.nativeEnum(IncomeSource) })).max(MAX_ROWS),
  })
  .refine((d) => d.expenses.length + d.income.length > 0, { message: "Select at least one transaction" });

export const importStatement = asyncHandler(async (req, res) => {
  const data = importSchema.parse(req.body);
  const result = await svc.importStatement((req as AuthenticatedRequest).userId, data);
  res.status(201).json({ success: true, data: result });
});
