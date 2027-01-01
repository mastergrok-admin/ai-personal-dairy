import { Plus } from "lucide-react";
import { NavLink, useLocation } from "react-router-dom";
import { TAB_ITEMS, type NavItem } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Phone navigation. Screens that aren't a tab belong to More. */
export function TabBar({ canAdd, onAdd }: { canAdd: boolean; onAdd: () => void }) {
  const { pathname } = useLocation();
  const isTab = TAB_ITEMS.some((t) => t.to === pathname);

  const tab = ({ to, label, icon: Icon }: NavItem) => {
    const active = pathname === to || (to === "/more" && !isTab);
    return (
      <NavLink
        key={to}
        to={to}
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-1 text-xs active:opacity-60",
          active ? "font-semibold text-blue-700 dark:text-ocean-accent" : "text-slate-600 dark:text-slate-400",
        )}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
        {label}
      </NavLink>
    );
  };

  return (
    <nav
      aria-label="Main"
      className="tab-bar fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white pb-[var(--safe-bottom)] dark:border-white/10 dark:bg-slate-900 lg:hidden"
    >
      <div className="mx-auto flex h-[var(--tab-bar)] max-w-lg">
        {TAB_ITEMS.slice(0, 2).map(tab)}
        {canAdd && <div className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={onAdd}
            aria-label="Add expense"
            className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white active:scale-95 dark:bg-ocean-accent dark:text-slate-900"
          >
            <Plus className="h-6 w-6" />
          </button>
        </div>}
        {TAB_ITEMS.slice(2).map(tab)}
      </div>
    </nav>
  );
}
