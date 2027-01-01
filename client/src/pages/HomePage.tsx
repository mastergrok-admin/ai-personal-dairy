import { Link, Navigate } from "react-router-dom";
import { CalendarDays, PieChart, Receipt, Users } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { isNativeApp } from "@/lib/platform";

const FEATURES = [
  {
    icon: PieChart,
    title: "One net worth",
    text: "Banks, FDs, mutual funds, stocks, gold and property, minus what you owe.",
  },
  {
    icon: CalendarDays,
    title: "Every due date",
    text: "EMIs, SIPs, card bills, premiums and renewals on a single calendar.",
  },
  {
    icon: Receipt,
    title: "Tax season, sorted",
    text: "Track 80C, compare old and new regimes, and keep GST filings in view.",
  },
  {
    icon: Users,
    title: "The whole family",
    text: "Record accounts, policies and documents for each family member.",
  },
];

function HomePage() {
  const { isAuthenticated } = useAuth();

  // People who installed the app don't need the introduction
  if (isNativeApp) return <Navigate to="/overview" replace />;

  return (
    <div className="py-8 sm:py-16">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
          Your family&apos;s money, in one place
        </h1>
        <p className="mt-5 text-lg text-slate-600 dark:text-slate-300">
          FinDiary keeps track of what you own, what you owe and what&apos;s due next. Built for
          Indian households.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to={isAuthenticated ? "/overview" : "/register"}
            className="rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {isAuthenticated ? "Go to overview" : "Create your account"}
          </Link>
          {!isAuthenticated && (
            <Link
              to="/login"
              className="rounded-lg border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-white dark:border-white/20 dark:text-slate-200 dark:hover:bg-white/5"
            >
              I have an account
            </Link>
          )}
        </div>
      </div>

      <dl className="mt-16 grid gap-x-10 gap-y-8 border-t border-slate-200 pt-10 dark:border-white/10 sm:grid-cols-2">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="flex gap-4">
            <Icon className="mt-0.5 h-6 w-6 shrink-0 text-blue-600 dark:text-ocean-accent" />
            <div>
              <dt className="font-semibold text-slate-900 dark:text-white">{title}</dt>
              <dd className="mt-1 text-sm text-slate-600 dark:text-slate-300">{text}</dd>
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default HomePage;
