import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import * as ctrl from "../controllers/calendar.js";

const router: Router = Router();
router.use(authenticate);

router.get("/", ctrl.month);

export { router as calendarRouter };
