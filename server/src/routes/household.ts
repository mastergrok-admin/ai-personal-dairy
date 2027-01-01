import { Router } from "express";
import * as ctrl from "../controllers/household.js";
import { authenticate } from "../middleware/authenticate.js";

const router: Router = Router();

router.get("/invites/preview", ctrl.preview); // shown before signing in
router.use(authenticate);
router.get("/", ctrl.get);
router.post("/invites", ctrl.invite);
router.post("/invites/accept", ctrl.accept);
router.delete("/invites/:id", ctrl.cancelInvite);
router.put("/members/:userId", ctrl.changeRole);
router.delete("/members/:userId", ctrl.removeMember);

export { router as householdRouter };
