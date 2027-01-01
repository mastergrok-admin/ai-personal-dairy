import type { Request, Response, NextFunction } from "express";
import { prisma } from "../models/prisma.js";
import { runDailyUpkeep } from "../services/upkeep.js";
import type { AuthenticatedRequest } from "./authenticate.js";

export interface HouseholdRequest extends AuthenticatedRequest {
  /** The person signed in. `userId` is whose finances they are working on. */
  actorId: string;
}

/** Personal settings and sends that a view-only member may still change. */
const VIEWER_MAY_WRITE = ["/api/reminders/email-settings", "/api/reports/settings", "/api/reports/email"];

/**
 * Runs after `authenticate` on every finance route. Members of a household act on
 * the owner's records, so services keep using `userId` and need no changes.
 */
export async function useHousehold(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const request = req as HouseholdRequest;
    request.actorId = request.userId;

    const membership = await prisma.householdMember.findUnique({
      where: { userId: request.actorId },
      include: { owner: { select: { isActive: true } } },
    });
    if (membership) {
      if (!membership.owner.isActive) {
        res.status(403).json({ success: false, error: "This family account is no longer active" });
        return;
      }
      const isRead = req.method === "GET" || req.method === "HEAD";
      const path = req.originalUrl.split("?")[0].replace(/\/+$/, "");
      if (membership.role === "viewer" && !isRead && !VIEWER_MAY_WRITE.includes(path)) {
        res.status(403).json({ success: false, error: "You have view-only access" });
        return;
      }
      request.userId = membership.ownerId;
    }

    await runDailyUpkeep(request.userId);
    next();
  } catch (error) {
    next(error);
  }
}
