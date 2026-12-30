import { Request, Response } from "express";
import { z } from "zod";
import * as svc from "../services/stocks.js";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { getParam } from "../utils/params.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const EXCHANGES = ["nse", "bse"] as const;
const TX_TYPES = ["buy", "sell", "dividend", "bonus", "split"] as const;

const createSchema = z.object({
  familyMemberId: z.string().min(1),
  companyName: z.string().min(1).max(200),
  tickerSymbol: z.string().min(1).max(20),
  exchange: z.enum(EXCHANGES),
  brokerName: z.string().max(100).optional(),
  dematLast4: z.string().length(4).optional(),
  currentPrice: z.number().min(0),
});

const updateSchema = z.object({
  companyName: z.string().min(1).max(200).optional(),
  brokerName: z.string().max(100).optional(),
  currentPrice: z.number().min(0).optional(),
});

const txSchema = z.object({
  type: z.enum(TX_TYPES),
  quantity: z.number().min(0.001),
  price: z.number().min(0),
  date: z.string().datetime(),
  brokerage: z.number().min(0).optional(),
  notes: z.string().max(300).optional(),
});

export const list = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await svc.listStocks((req as AuthenticatedRequest).userId) });
});

export const summary = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await svc.getStockSummary((req as AuthenticatedRequest).userId) });
});

export const create = asyncHandler(async (req: Request, res: Response) => {
  const parsed = createSchema.parse(req.body);
  res.status(201).json({
    success: true,
    data: await svc.createStock((req as AuthenticatedRequest).userId, parsed),
  });
});

export const update = asyncHandler(async (req: Request, res: Response) => {
  const parsed = updateSchema.parse(req.body);
  res.json({
    success: true,
    data: await svc.updateStock(getParam(req.params.id), (req as AuthenticatedRequest).userId, parsed),
  });
});

export const remove = asyncHandler(async (req: Request, res: Response) => {
  await svc.deleteStock(getParam(req.params.id), (req as AuthenticatedRequest).userId);
  res.json({ success: true });
});

export const transactions = asyncHandler(async (req: Request, res: Response) => {
  const data = await svc.getTransactions(getParam(req.params.id), (req as AuthenticatedRequest).userId);
  res.json({ success: true, data });
});

export const addTx = asyncHandler(async (req: Request, res: Response) => {
  const parsed = txSchema.parse(req.body);
  const data = await svc.addTransaction(getParam(req.params.id), (req as AuthenticatedRequest).userId, parsed);
  res.status(201).json({ success: true, data });
});

export const removeTx = asyncHandler(async (req: Request, res: Response) => {
  await svc.removeTransaction(
    getParam(req.params.txId),
    getParam(req.params.id),
    (req as AuthenticatedRequest).userId
  );
  res.json({ success: true });
});
