import { z } from "zod";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { searchSchemes, updatePrices } from "../services/prices.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/errors.js";

export const schemes = asyncHandler(async (req, res) => {
  const { q } = z.object({ q: z.string().trim().min(3).max(100) }).parse(req.query);
  try {
    res.json({ success: true, data: await searchSchemes(q) });
  } catch (error) {
    console.error("[Prices] Scheme search failed:", error);
    throw new AppError("Fund prices aren't available right now. Try again later", 502);
  }
});

export const update = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await updatePrices((req as AuthenticatedRequest).userId) });
});
