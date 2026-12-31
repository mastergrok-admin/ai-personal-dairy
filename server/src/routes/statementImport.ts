import { Router } from "express";
import { importStatement } from "../controllers/statementImport.js";
import { authenticate } from "../middleware/authenticate.js";

export const statementImportRouter: Router = Router();

statementImportRouter.use(authenticate);
statementImportRouter.post("/", importStatement);
