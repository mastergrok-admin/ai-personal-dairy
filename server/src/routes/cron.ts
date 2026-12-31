import { Router } from "express";
import { runReminderEmails } from "../controllers/cron.js";

export const cronRouter: Router = Router();

// Called by a scheduler, not a signed-in user: guarded by CRON_SECRET
cronRouter.post("/reminder-emails", runReminderEmails);
