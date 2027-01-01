import { ChevronRight, LogOut, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { cardCls } from "@/components/ui/styles";
import { useAuth } from "@/hooks/useAuth";
import { useTheme } from "@/hooks/useTheme";
import { ADMIN_NAV_ITEMS, NAV_GROUPS, TAB_ITEMS } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const rowCls =
  "flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-slate-900 active:bg-slate-100 dark:text-white dark:active:bg-white/10";
const headingCls = "px-4 pb-2 text-sm font-semibold text-slate-600 dark:text-slate-400";

/** Phone menu: every section that isn't on the tab bar. */
export default function MorePage() {
  const { user, hasPermission, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const tabs = new Set(TAB_ITEMS.map((t) => t.to));

  const groups = [
    ...NAV_GROUPS,
    { label: "Admin", items: ADMIN_NAV_ITEMS.filter((i) => hasPermission(i.permission)) },
  ]
    .map((g) => ({ label: g.label ?? "Summary", items: g.items.filter((i) => !tabs.has(i.to) && i.to !== "/account") }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <h1 className="sr-only">More</h1>
      <Link to="/account" className={cn(cardCls, rowCls, "py-4")}>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">{user?.name}</span>
          <span className="block truncate text-sm text-slate-600 dark:text-slate-400">{user?.email}</span>
        </span>
        <span className="text-sm text-slate-600 dark:text-slate-400">Account</span>
        <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden="true" />
      </Link>

      {groups.map((group) => (
        <section key={group.label}>
          <h2 className={headingCls}>{group.label}</h2>
          <ul className={cn(cardCls, "divide-y divide-slate-100 overflow-hidden dark:divide-slate-700")}>
            {group.items.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <Link to={to} className={rowCls}>
                  <Icon className="h-5 w-5 text-blue-600 dark:text-ocean-accent" aria-hidden="true" />
                  <span className="flex-1">{label}</span>
                  <ChevronRight className="h-5 w-5 text-slate-400" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className={cn(cardCls, "divide-y divide-slate-100 overflow-hidden dark:divide-slate-700")}>
        <button type="button" onClick={toggleTheme} className={rowCls}>
          {theme === "dark" ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
          {theme === "dark" ? "Use light mode" : "Use dark mode"}
        </button>
        <button
          type="button"
          onClick={async () => {
            await logout();
            toast.success("Logged out");
          }}
          className={cn(rowCls, "text-red-600 dark:text-red-400")}
        >
          <LogOut className="h-5 w-5" aria-hidden="true" />
          Log out
        </button>
      </div>
    </div>
  );
}
