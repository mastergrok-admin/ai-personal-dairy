import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { CALENDAR_EVENT_LABELS, type CalendarEvent, type CalendarMonthResponse } from "@diary/shared";
import { EmptyState, PageHeader, PageSkeleton, StatCard } from "@/components/ui/page-kit";
import { cardCls, pageCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { cn } from "@/lib/utils";
import { formatINR, monthLabel, todayInput } from "@/utils/format";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MAX_PER_DAY = 3;

function dayNumber(event: CalendarEvent): number {
  return Number(event.date.slice(8));
}

export default function CalendarPage() {
  const now = new Date();
  const [{ month, year }, setPeriod] = useState({ month: now.getMonth() + 1, year: now.getFullYear() });
  const { data, loading } = useApiData<CalendarMonthResponse>(`/calendar?month=${month}&year=${year}`);

  function move(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setPeriod({ month: d.getMonth() + 1, year: d.getFullYear() });
  }

  const events = data?.events ?? [];
  const byDay = new Map<number, CalendarEvent[]>();
  for (const e of events) byDay.set(dayNumber(e), [...(byDay.get(dayNumber(e)) ?? []), e]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const leadingBlanks = (new Date(year, month - 1, 1).getDay() + 6) % 7; // Monday first
  const today = todayInput();
  const isToday = (day: number) =>
    today === `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const navCls =
    "rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-white dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5";

  return (
    <div className={pageCls}>
      <PageHeader title="Calendar" description="Payments, maturities and deadlines from every section.">
        <button type="button" className={navCls} onClick={() => move(-1)} aria-label="Previous month">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <span aria-live="polite" className="min-w-36 text-center font-semibold text-slate-900 dark:text-white">
          {monthLabel(month, year, "long")}
        </span>
        <button type="button" className={navCls} onClick={() => move(1)} aria-label="Next month">
          <ChevronRight className="h-5 w-5" />
        </button>
      </PageHeader>

      {loading ? (
        <PageSkeleton />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Going out" value={formatINR(data?.totalOut ?? 0)} />
            <StatCard label="Coming in" value={formatINR(data?.totalIn ?? 0)} />
            <StatCard label="Events" value={String(events.length)} />
          </div>

          <div className={cn(cardCls, "hidden overflow-hidden md:block")}>
            <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-700">
              {WEEKDAYS.map((d) => (
                <div key={d} className="px-2 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-px bg-slate-200 dark:bg-slate-700">
              {Array.from({ length: leadingBlanks }, (_, i) => (
                <div key={`blank-${i}`} className="bg-slate-50 dark:bg-slate-900/60" />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                const dayEvents = byDay.get(day) ?? [];
                return (
                  <div key={day} className="min-h-24 min-w-0 bg-white p-1.5 dark:bg-slate-800">
                    <span
                      className={cn(
                        "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs",
                        isToday(day)
                          ? "bg-blue-600 font-semibold text-white dark:bg-ocean-accent dark:text-slate-900"
                          : "text-slate-500 dark:text-slate-400",
                      )}
                    >
                      {day}
                    </span>
                    {dayEvents.slice(0, MAX_PER_DAY).map((e) => (
                      <Link
                        key={e.id}
                        to={e.link}
                        title={`${e.title}${e.amount ? `: ${formatINR(e.amount)}` : ""}`}
                        className={cn(
                          "mt-1 block truncate rounded px-1.5 py-0.5 text-xs hover:underline",
                          e.direction === "in"
                            ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/50 dark:text-emerald-200"
                            : e.direction === "out"
                              ? "bg-blue-100 text-blue-900 dark:bg-blue-900/50 dark:text-blue-100"
                              : "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
                        )}
                      >
                        {e.title}
                      </Link>
                    ))}
                    {dayEvents.length > MAX_PER_DAY && (
                      <p className="mt-1 px-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {dayEvents.length - MAX_PER_DAY} more below
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {events.length === 0 ? (
            <EmptyState icon={CalendarDays} title="Nothing scheduled" text="Loans, SIPs, card bills, subscriptions and policies show up here once you add them." />
          ) : (
            <ul aria-label="All events this month" className={cn(cardCls, "divide-y divide-slate-100 dark:divide-slate-700")}>
              {events.map((e) => (
                <li key={e.id}>
                  <Link to={e.link} className="flex items-center gap-4 px-4 py-3 hover:bg-slate-50 dark:hover:bg-white/5">
                    <span className="w-8 text-center text-lg font-semibold text-slate-900 dark:text-white">{dayNumber(e)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900 dark:text-white">{e.title}</span>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">{CALENDAR_EVENT_LABELS[e.type]}</span>
                    </span>
                    {e.amount !== null && (
                      <span className={cn("text-sm font-semibold tabular-nums", e.direction === "in" ? "text-emerald-700 dark:text-emerald-400" : "text-slate-900 dark:text-white")}>
                        {e.direction === "in" ? "+" : ""}{formatINR(e.amount)}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
