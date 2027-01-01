import { Suspense, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { ChevronLeft, Search, Sun, Moon } from "lucide-react";
import Sidebar from "./Sidebar";
import { TabBar } from "./TabBar";
import { AddExpenseSheet } from "@/components/features/expenses/AddExpenseSheet";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { AppLockOffer } from "@/components/features/auth/AppLockOffer";
import { VerificationBanner } from "@/components/features/auth/VerificationBanner";
import { CommandPalette } from "@/components/ui/command-palette";
import { Skeleton } from "@/components/ui/skeleton";
import { onNotificationTap, syncNotifications } from "@/lib/notifications";
import { TAB_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function SidebarLayout() {
  const [addOpen, setAddOpen] = useState(false);
  // Bumped after adding from the tab bar, so whatever is on screen reloads
  const [dataVersion, setDataVersion] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const isTab = TAB_ITEMS.some((t) => t.to === location.pathname);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem("sidebarCollapsed") === "true";
  });
  const [cmdOpen, setCmdOpen] = useState(false);
  const { user, household } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const showVerificationBanner = user && !user.emailVerified;

  // Each screen starts at the top, as it would in an app
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    syncNotifications().catch((error) => console.error("Could not update notifications:", error));
  }, [dataVersion]);
  useEffect(() => onNotificationTap(navigate), [navigate]);

  function goBack() {
    // "default" means this screen was opened directly, so there is nothing to go back to
    if (location.key === "default") navigate("/more");
    else navigate(-1);
  }

  function toggleCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("sidebarCollapsed", String(next));
      return next;
    });
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-ocean-900">
      <Sidebar
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={toggleCollapse}
      />

      <div className={cn(
        "transition-all duration-300",
        sidebarCollapsed ? "lg:pl-16" : "lg:pl-60"
      )}>
        {/* Top bar */}
        <header
          className={cn(
            "sticky top-0 z-30 flex items-center justify-between px-4 pb-2 pt-[calc(0.5rem+var(--safe-top))] lg:px-6 lg:py-3",
            "border-b border-slate-200 bg-white dark:border-white/10 dark:bg-ocean-900"
          )}
        >
          <div className="flex items-center gap-3">
            {isTab ? (
              <span className="text-lg font-bold text-slate-900 dark:text-white lg:hidden">FinDiary</span>
            ) : (
              <button
                type="button"
                onClick={goBack}
                className="-ml-2 flex items-center gap-1 rounded-md p-2 font-medium text-blue-700 active:opacity-60 dark:text-ocean-accent lg:hidden"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                Back
              </button>
            )}
            <div className="hidden lg:block">
              <span className="text-sm font-medium text-slate-500 dark:text-white/40">
                {greeting()},{" "}
              </span>
              <span className="text-sm font-semibold text-slate-800 dark:text-white">
                {user?.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCmdOpen(true)}
              className={cn(
                "hidden items-center gap-2 rounded-lg border px-3 py-1.5 text-xs sm:flex",
                "border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:text-white/40 dark:hover:bg-white/5"
              )}
            >
              Search
              <kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px] dark:border-white/10">
                Ctrl K
              </kbd>
            </button>

            <button
              onClick={() => setCmdOpen(true)}
              className="rounded-md p-2.5 text-slate-500 hover:bg-slate-100 dark:text-white/50 dark:hover:bg-white/5 sm:hidden"
              aria-label="Search"
            >
              <Search className="h-5 w-5" />
            </button>

            <button
              onClick={toggleTheme}
              className="rounded-md p-2.5 text-slate-500 hover:bg-slate-100 dark:text-white/50 dark:hover:bg-white/5 max-lg:hidden"
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {household && (
          <p className="border-b border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-950 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-100 lg:px-6">
            {household.ownerName}&apos;s finances{household.role === "viewer" && ", view only"}
          </p>
        )}

        {/* Page content */}
        <main className="p-4 pb-[calc(var(--tab-bar)+var(--safe-bottom)+1.5rem)] lg:p-6">
          {showVerificationBanner && (
            // Phones have no room to repeat it on every screen
            <div className={cn(location.pathname !== "/overview" && "max-lg:hidden")}>
              <VerificationBanner />
            </div>
          )}
          <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
            <div key={`${location.pathname}:${dataVersion}`} className="animate-page-in">
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>

      <TabBar canAdd={household?.role !== "viewer"} onAdd={() => setAddOpen(true)} />
      <AddExpenseSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={() => {
          setAddOpen(false);
          setDataVersion((v) => v + 1);
        }}
      />
      <AppLockOffer />
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
      <Toaster position="top-right" containerStyle={{ top: "calc(1rem + var(--safe-top))" }} />
    </div>
  );
}

export default SidebarLayout;
