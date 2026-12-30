import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import * as ctrl from "../controllers/gst.js";

const router: Router = Router();
router.use(authenticate);

router.get("/profile", ctrl.getProfile);
router.put("/profile", ctrl.upsertProfile);
router.get("/entries", ctrl.listEntries);
router.post("/entries", ctrl.createEntry);
router.put("/entries/:id", ctrl.updateEntry);
router.delete("/entries/:id", ctrl.deleteEntry);
router.get("/summary", ctrl.gstSummary);

export { router as gstRouter };
