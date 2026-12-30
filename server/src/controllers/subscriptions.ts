import { Request, Response } from "express";
import { z } from "zod";
import * as svc from "../services/subscriptions.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { getParam } from "../utils/params.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { NotFoundError } from "../utils/errors.js";

const SUB_CATEGORIES = [
  "ott","internet","mobile","electricity","gas","water",
  "gym","cloud_storage","software","newspaper","other",
] as const;
const BILLING_CYCLES = ["monthly","quarterly","half_yearly","annual"] as const;

const createSchema = z.object({
  name: z.string().min(1).max(200),
  category: z.enum(SUB_CATEGORIES),
  amount: z.number().min(0),
  billingCycle: z.enum(BILLING_CYCLES),
  nextDueDate: z.string().datetime(),
  autoPay: z.boolean().optional(),
  notes: z.string().max(300).optional(),
});

const updateSchema = createSchema.partial().omit({ category: true });

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await svc.listSubscriptions((req as AuthenticatedRequest).userId) });
});

export const summary = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await svc.getSubscriptionSummary((req as AuthenticatedRequest).userId) });
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const parsed = createSchema.parse(req.body);
  res.status(201).json({ success: true, data: await svc.createSubscription((req as AuthenticatedRequest).userId, parsed) });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const parsed = updateSchema.parse(req.body);
  res.json({ success: true, data: await svc.updateSubscription(getParam(req.params.id), (req as AuthenticatedRequest).userId, parsed) });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteSubscription(getParam(req.params.id), (req as AuthenticatedRequest).userId);
  res.json({ success: true });
});

export const renew = asyncHandler(async (req: Request, res: Response) => {
  const result = await svc.renewSubscription(getParam(req.params.id), (req as AuthenticatedRequest).userId);
  if (!result) { throw new NotFoundError("Subscription not found"); }
  res.json({ success: true, data: result });
});
