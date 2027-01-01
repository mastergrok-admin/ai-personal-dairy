import { Router } from "express";
import type { AuthenticatedRequest } from "../middleware/authenticate.js";
import { getMoneyPicture } from "../services/planning.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router: Router = Router();

router.get(
  "/picture",
  asyncHandler(async (req, res) => {
    res.json({ success: true, data: await getMoneyPicture((req as AuthenticatedRequest).userId) });
  }),
);

export { router as planningRouter };
