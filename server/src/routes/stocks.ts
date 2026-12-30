import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import * as ctrl from "../controllers/stocks.js";

const router: Router = Router();
router.use(authenticate);

router.get("/", ctrl.list);
router.get("/summary", ctrl.summary);
router.post("/", ctrl.create);
router.put("/:id", ctrl.update);
router.delete("/:id", ctrl.remove);
router.get("/:id/transactions", ctrl.transactions);
router.post("/:id/transactions", ctrl.addTx);
router.delete("/:id/transactions/:txId", ctrl.removeTx);

export { router as stocksRouter };
