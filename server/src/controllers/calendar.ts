import { Request, Response } from "express";
import { z } from "zod";
import * as svc from "../services/calendar.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { todayInIndia } from "../utils/dates.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const querySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
});

export const month = asyncHandler(async (req: Request, res: Response) => {
  const query = querySchema.parse(req.query);
  res.json({
    success: true,
    data: await svc.getCalendarMonth((req as AuthenticatedRequest).userId, query.month, query.year),
  });
});

export const upcoming = asyncHandler(async (req: Request, res: Response) => {
  const { days } = z.object({ days: z.coerce.number().int().min(1).max(90) }).parse(req.query);
  res.json({
    success: true,
    data: await svc.getUpcomingEvents((req as AuthenticatedRequest).userId, todayInIndia(), days),
  });
});
