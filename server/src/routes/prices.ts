import { Router } from "express";
import * as ctrl from "../controllers/prices.js";

const router: Router = Router();

router.get("/schemes", ctrl.schemes);
router.post("/update", ctrl.update);

export { router as pricesRouter };
