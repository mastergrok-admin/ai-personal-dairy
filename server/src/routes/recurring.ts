import { Router } from "express";
import * as ctrl from "../controllers/recurring.js";

const router: Router = Router();

router.get("/", ctrl.list);
router.post("/", ctrl.create);
router.put("/:id", ctrl.update);
router.delete("/:id", ctrl.remove);

export { router as recurringRouter };
