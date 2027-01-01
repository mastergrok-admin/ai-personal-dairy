import { lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/layout/Layout";
import SidebarLayout from "./components/layout/SidebarLayout";
import HomePage from "./pages/HomePage";
import NotFoundPage from "./pages/NotFoundPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import AuthCallbackPage from "./pages/AuthCallbackPage";
import EmailLinkPage from "./pages/EmailLinkPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import JoinPage from "./pages/JoinPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import { ProtectedRoute } from "./components/features/auth/ProtectedRoute";

// Signed-in pages load on demand
const OverviewPage = lazy(() => import("./pages/OverviewPage"));
const AffordPage = lazy(() => import("./pages/finance/AffordPage"));
const RecurringPage = lazy(() => import("./pages/finance/RecurringPage"));
const ReportPage = lazy(() => import("./pages/finance/ReportPage"));
const MorePage = lazy(() => import("./pages/MorePage"));
const AccountPage = lazy(() => import("./pages/AccountPage"));
const FamilyPage = lazy(() => import("./pages/finance/FamilyPage"));
const RemindersPage = lazy(() => import("./pages/finance/RemindersPage"));
const BankAccountsPage = lazy(() => import("./pages/finance/BankAccountsPage"));
const CreditCardsPage = lazy(() => import("./pages/finance/CreditCardsPage"));
const LoansPage = lazy(() => import("./pages/finance/LoansPage"));
const IncomePage = lazy(() => import("./pages/finance/IncomePage"));
const ExpensesPage = lazy(() => import("./pages/finance/ExpensesPage"));
const StatementImportPage = lazy(() => import("./pages/finance/StatementImportPage"));
const LendingPage = lazy(() => import("./pages/finance/LendingPage"));
const NetWorthPage = lazy(() => import("./pages/finance/NetWorthPage"));
const InvestmentsPage = lazy(() => import("./pages/finance/InvestmentsPage"));
const InsurancePage = lazy(() => import("./pages/finance/InsurancePage"));
const TaxPlannerPage = lazy(() => import("./pages/finance/TaxPlannerPage"));
const PassiveIncomePage = lazy(() => import("./pages/finance/PassiveIncomePage"));
const BudgetPage = lazy(() => import("./pages/finance/BudgetPage"));
const GoalsPage = lazy(() => import("./pages/finance/GoalsPage"));
const VehiclesPage = lazy(() => import("./pages/finance/VehiclesPage"));
const AdminUsersPage = lazy(() => import("./pages/admin/AdminUsersPage"));
const AdminRolesPage = lazy(() => import("./pages/admin/AdminRolesPage"));
const AdminPermissionsPage = lazy(() => import("./pages/admin/AdminPermissionsPage"));
const InvitePage = lazy(() => import("./pages/InvitePage"));
const AdminSettingsPage = lazy(() => import("./pages/admin/AdminSettingsPage"));
const CalendarPage = lazy(() => import("./pages/finance/CalendarPage"));
const StocksPage = lazy(() => import("./pages/finance/StocksPage"));
const GSTPage = lazy(() => import("./pages/finance/GSTPage"));
const SalarySlipsPage = lazy(() => import("./pages/finance/SalarySlipsPage"));
const DocumentsPage = lazy(() => import("./pages/finance/DocumentsPage"));
const SubscriptionsPage = lazy(() => import("./pages/finance/SubscriptionsPage"));

function App() {
  return (
    <Routes>
      {/* Public routes — simple header layout */}
      <Route path="/" element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="join" element={<JoinPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="auth/reset-password" element={<ResetPasswordPage />} />
        <Route path="auth/callback" element={<AuthCallbackPage />} />
        <Route path="auth/verify-email" element={<EmailLinkPage endpoint="/auth/verify-email" />} />
        <Route path="auth/invite" element={<EmailLinkPage endpoint="/invites/accept" />} />
      </Route>

      {/* Authenticated routes — sidebar layout */}
      <Route
        element={
          <ProtectedRoute>
            <SidebarLayout />
          </ProtectedRoute>
        }
      >
        <Route path="overview" element={<OverviewPage />} />
        <Route path="dashboard" element={<Navigate to="/overview" replace />} />
        <Route path="afford" element={<AffordPage />} />
        <Route path="recurring" element={<RecurringPage />} />
        <Route path="report" element={<ReportPage />} />
        <Route path="more" element={<MorePage />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="bank-accounts" element={<BankAccountsPage />} />
        <Route path="family" element={<FamilyPage />} />
        <Route path="invites" element={<InvitePage />} />

        <Route path="credit-cards" element={<CreditCardsPage />} />
        <Route path="loans" element={<LoansPage />} />

        <Route path="reminders" element={<RemindersPage />} />

        <Route path="income" element={<IncomePage />} />
        <Route path="expenses" element={<ExpensesPage />} />
        <Route path="expenses/import" element={<StatementImportPage />} />
        <Route path="lending" element={<LendingPage />} />
        <Route path="net-worth" element={<NetWorthPage />} />
        <Route path="investments" element={<InvestmentsPage />} />
        <Route path="insurance" element={<InsurancePage />} />
        <Route path="tax" element={<TaxPlannerPage />} />
        <Route path="passive-income" element={<PassiveIncomePage />} />
        <Route path="budget" element={<BudgetPage />} />
        <Route path="goals" element={<GoalsPage />} />
        <Route path="vehicles" element={<VehiclesPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="stocks" element={<StocksPage />} />
        <Route path="gst" element={<GSTPage />} />
        <Route path="salary-slips" element={<SalarySlipsPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="subscriptions" element={<SubscriptionsPage />} />

        {/* Admin routes */}
        <Route path="admin/users" element={<ProtectedRoute permission="user.read"><AdminUsersPage /></ProtectedRoute>} />
        <Route path="admin/roles" element={<ProtectedRoute permission="role.read"><AdminRolesPage /></ProtectedRoute>} />
        <Route path="admin/permissions" element={<ProtectedRoute permission="permission.read"><AdminPermissionsPage /></ProtectedRoute>} />
        <Route path="admin/settings" element={<ProtectedRoute permission="admin.settings.read"><AdminSettingsPage /></ProtectedRoute>} />
      </Route>

      <Route path="*" element={<Layout />}>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
