import { Router } from "express";
import * as ctrl from "../controllers/reports.js";

const router: Router = Router();

router.get("/monthly", ctrl.monthly);
router.get("/monthly.pdf", ctrl.monthlyPdf);
router.post("/email", ctrl.email);
router.get("/settings", ctrl.getSettings);
router.put("/settings", ctrl.updateSettings);

export { router as reportsRouter };
