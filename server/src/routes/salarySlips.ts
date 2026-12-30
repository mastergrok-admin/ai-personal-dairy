import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import * as ctrl from "../controllers/salarySlips.js";

const router: Router = Router();
router.use(authenticate);

router.get("/", ctrl.list);
router.get("/summary", ctrl.slipSummary);
router.post("/", ctrl.create);
router.put("/:id", ctrl.update);
router.delete("/:id", ctrl.remove);

export { router as salarySlipsRouter };
