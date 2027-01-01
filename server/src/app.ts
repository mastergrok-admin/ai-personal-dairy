import express, { type Express, type Router } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import passport from "./config/passport.js";
import { env } from "./config/env.js";
import { authenticate } from "./middleware/authenticate.js";
import { useHousehold } from "./middleware/household.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { healthRouter } from "./routes/health.js";
import { cronRouter } from "./routes/cron.js";
import { authRouter } from "./routes/auth.js";
import { usersRouter } from "./routes/users.js";
import { rolesRouter } from "./routes/roles.js";
import { permissionsRouter } from "./routes/permissions.js";
import { appSettingsRouter } from "./routes/appSettings.js";
import { invitesRouter } from "./routes/invites.js";
import { householdRouter } from "./routes/household.js";
import { planningRouter } from "./routes/planning.js";
import { pricesRouter } from "./routes/prices.js";
import { reportsRouter } from "./routes/reports.js";
import { recurringRouter } from "./routes/recurring.js";
import { familyMembersRouter } from "./routes/familyMembers.js";
import { bankAccountsRouter } from "./routes/bankAccounts.js";
import { creditCardsRouter } from "./routes/creditCards.js";
import { loansRouter } from "./routes/loans.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { remindersRouter } from "./routes/reminders.js";
import { fixedDepositsRouter } from "./routes/fixedDeposits.js";
import { incomeRouter } from "./routes/income.js";
import { expensesRouter } from "./routes/expenses.js";
import { lendingRouter } from "./routes/lending.js";
import { mutualFundsRouter } from "./routes/mutualFunds.js";
import { ppfRouter } from "./routes/ppf.js";
import { epfRouter } from "./routes/epf.js";
import { npsRouter } from "./routes/nps.js";
import { postOfficeRouter } from "./routes/postOffice.js";
import { sgbRouter } from "./routes/sgb.js";
import { chitFundsRouter } from "./routes/chitFunds.js";
import { goldRouter } from "./routes/gold.js";
import { propertiesRouter } from "./routes/properties.js";
import { investmentsRouter } from "./routes/investments.js";
import { insuranceRouter } from "./routes/insurance.js";
import { taxRouter } from "./routes/tax.js";
import { passiveIncomeRouter } from "./routes/passiveIncome.js";
import { budgetRouter } from "./routes/budget.js";
import { goalsRouter } from "./routes/goals.js";
import { vehiclesRouter } from "./routes/vehicles.js";
import { stocksRouter } from "./routes/stocks.js";
import { gstRouter } from "./routes/gst.js";
import { salarySlipsRouter } from "./routes/salarySlips.js";
import { documentsRouter } from "./routes/documents.js";
import { subscriptionsRouter } from "./routes/subscriptions.js";
import { calendarRouter } from "./routes/calendar.js";
import { statementImportRouter } from "./routes/statementImport.js";

const app: Express = express();

// Serialize BigInt (used for balance fields in Prisma) to Number in JSON responses
app.set("json replacer", (_key: string, value: unknown) =>
  typeof value === "bigint" ? Number(value) : value,
);

app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  }),
);
app.use(morgan("dev"));
app.use("/api/statement-import", express.json({ limit: "2mb" })); // up to 2,000 rows
app.use(express.json());
app.use(cookieParser());
app.use(passport.initialize());

// Routes
app.use("/api/health", healthRouter);
app.use("/api/cron", cronRouter);
app.use("/api/auth", authRouter);
app.use("/api/users", usersRouter);
app.use("/api/roles", rolesRouter);
app.use("/api/permissions", permissionsRouter);

app.use("/api/admin/settings", appSettingsRouter);
app.use("/api/invites", invitesRouter);

app.use("/api/household", householdRouter);

// Everything that reads or writes finances. Add new finance routes here, so that
// household members reach the owner's records and view-only access is enforced.
const financeRoutes: Record<string, Router> = {
  "/api/family-members": familyMembersRouter,
  "/api/bank-accounts": bankAccountsRouter,
  "/api/credit-cards": creditCardsRouter,
  "/api/loans": loansRouter,
  "/api/dashboard": dashboardRouter,
  "/api/reminders": remindersRouter,
  "/api/fixed-deposits": fixedDepositsRouter,
  "/api/income": incomeRouter,
  "/api/expenses": expensesRouter,
  "/api/lending": lendingRouter,
  "/api/mutual-funds": mutualFundsRouter,
  "/api/ppf": ppfRouter,
  "/api/epf": epfRouter,
  "/api/nps": npsRouter,
  "/api/post-office-schemes": postOfficeRouter,
  "/api/sgb": sgbRouter,
  "/api/chit-funds": chitFundsRouter,
  "/api/gold": goldRouter,
  "/api/properties": propertiesRouter,
  "/api/investments": investmentsRouter,
  "/api/insurance": insuranceRouter,
  "/api/tax": taxRouter,
  "/api/passive-income": passiveIncomeRouter,
  "/api/budget": budgetRouter,
  "/api/goals": goalsRouter,
  "/api/vehicles": vehiclesRouter,
  "/api/stocks": stocksRouter,
  "/api/gst": gstRouter,
  "/api/salary-slips": salarySlipsRouter,
  "/api/documents": documentsRouter,
  "/api/subscriptions": subscriptionsRouter,
  "/api/calendar": calendarRouter,
  "/api/statement-import": statementImportRouter,
  "/api/recurring": recurringRouter,
  "/api/planning": planningRouter,
  "/api/prices": pricesRouter,
  "/api/reports": reportsRouter,
};
for (const [path, router] of Object.entries(financeRoutes)) {
  app.use(path, authenticate, useHousehold, router);
}

// Error handling
app.use(errorHandler);

export default app;
