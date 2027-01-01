import { Router, type Router as RouterType } from "express";
import { prisma } from "../models/prisma.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const healthRouter: RouterType = Router();

healthRouter.get("/", (_req, res) => {
  res.json({
    success: true,
    data: {
      status: "ok",
      timestamp: new Date().toISOString(),
    },
  });
});

/** Also reads from the database. Called on a schedule, so that a free database isn't paused. */
healthRouter.get(
  "/db",
  asyncHandler(async (_req, res) => {
    await prisma.role.findFirst({ select: { id: true } });
    res.json({ success: true, data: { status: "ok" } });
  }),
);
