import { useState } from "react";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import toast from "react-hot-toast";
import type { MonthlyReport } from "@diary/shared";
import { EmptyState, PageHeader, PageSkeleton, StatCard } from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, pageCls, tdCls, thCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { saveFile } from "@/lib/files";
import { isNativeApp } from "@/lib/platform";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { formatDate, formatINR, monthLabel } from "@/utils/format";

const signed = (paise: number) => (paise > 0 ? `+${formatINR(paise)}` : formatINR(paise));

function EmailSetting() {
  const { data, reload } = useApiData<{ enabled: boolean; email: string; emailVerified: boolean }>("/reports/settings");
  if (!data) return null;
  return (
    <label className={cn(cardCls, "flex items-start gap-3 p-4 text-sm")}>
      <input
        type="checkbox"
        className="mt-1"
        checked={data.enabled}
        disabled={!data.emailVerified && !data.enabled}
        onChange={async (e) => {
          const res = await apiResult("/reports/settings", { method: "PUT", body: JSON.stringify({ enabled: e.target.checked }) });
          if (res.success) reload();
        }}
      />
      <span>
        <span className="block font-medium text-slate-900 dark:text-white">Email me this report every month</span>
        <span className="block text-slate-500 dark:text-slate-400">
          {data.emailVerified ? `Sent to ${data.email} at the start of each month` : "Verify your email address to turn this on"}
        </span>
      </span>
    </label>
  );
}

export default function ReportPage() {
  // The latest complete month is the one worth reading
  const [period, setPeriod] = useState(() => {
    const d = new Date();
    d.setDate(0);
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  });
  const [busy, setBusy] = useState(false);
  const { month, year } = period;
  const query = `month=${month}&year=${year}`;
  const { data: r, loading } = useApiData<MonthlyReport>(`/reports/monthly?${query}`);

  function move(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setPeriod({ month: d.getMonth() + 1, year: d.getFullYear() });
  }

  async function download() {
    setBusy(true);
    await saveFile(`/reports/monthly.pdf?${query}`, `FinDiary ${monthLabel(month, year)}.pdf`);
    setBusy(false);
  }

  async function email() {
    setBusy(true);
    const res = await apiResult("/reports/email", { method: "POST", body: JSON.stringify({ month, year }) });
    setBusy(false);
    if (res.success) toast.success("Report sent to your email");
  }

  const navCls = "rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-white dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5";
  const isEmpty = r && r.income === 0 && r.expenses === 0;

  return (
    <div className={pageCls}>
      <PageHeader title="Monthly Report" description="What changed, where the money went and how much you saved.">
        {r && !isEmpty && (
          <>
            <button type="button" disabled={busy} onClick={email} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-white disabled:opacity-60 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
              Email to me
            </button>
            <ShimmerButton disabled={busy} onClick={download}>{isNativeApp ? "Share PDF" : "Download PDF"}</ShimmerButton>
          </>
        )}
      </PageHeader>

      <div className="flex items-center justify-center gap-3">
        <button type="button" className={navCls} onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></button>
        <h2 aria-live="polite" className="min-w-40 text-center text-lg font-semibold text-slate-900 dark:text-white">{monthLabel(month, year, "long")}</h2>
        <button type="button" className={navCls} onClick={() => move(1)} aria-label="Next month"><ChevronRight className="h-5 w-5" /></button>
      </div>

      {loading ? (
        <PageSkeleton />
      ) : !r || isEmpty ? (
        <EmptyState icon={FileText} title="Nothing recorded this month" text="Add income and expenses for the month to see its report." />
      ) : (
        <>
          {r.highlights.length > 0 && (
            <ul className="space-y-1 text-lg text-slate-900 dark:text-white">
              {r.highlights.map((h) => <li key={h}>{h}</li>)}
            </ul>
          )}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Income" value={formatINR(r.income)} hint={`${formatINR(r.previous.income)} the month before`} />
            <StatCard label="Spending" value={formatINR(r.expenses)} hint={`${formatINR(r.previous.expenses)} the month before`} />
            <StatCard label="Saved" value={formatINR(r.saved)} tone={r.saved < 0 ? "bad" : "good"} hint={r.income > 0 ? `${r.savingsRate}% of income` : undefined} />
            <StatCard label="Net worth today" value={formatINR(r.netWorth)} />
          </div>

          {r.categories.length > 0 && (
            <div className={cn(cardCls, "sm:overflow-x-auto")}>
              <table className="stack-table w-full text-left">
                <thead className="border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className={thCls}>Category</th>
                    <th className={cn(thCls, "text-right")}>Spent</th>
                    <th className={cn(thCls, "text-right")}>Change</th>
                    <th className={cn(thCls, "text-right")}>Budget</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                  {r.categories.map((c) => (
                    <tr key={c.category}>
                      <td className={cn(tdCls, "font-medium text-slate-900 dark:text-white")}>{c.label}</td>
                      <td data-label="Spent" className={cn(tdCls, "text-right tabular-nums")}>{formatINR(c.amount)}</td>
                      <td data-label="Change" className={cn(tdCls, "text-right tabular-nums")}>{signed(c.change)}</td>
                      <td data-label="Budget" className={cn(tdCls, "text-right tabular-nums", c.budget !== null && c.amount > c.budget && "font-semibold text-red-600 dark:text-red-400")}>
                        {c.budget === null ? "None" : formatINR(c.budget)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {r.largest.length > 0 && (
            <section className={cn(cardCls, "p-5")}>
              <h2 className="font-semibold text-slate-900 dark:text-white">Largest expenses</h2>
              <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-700">
                {r.largest.map((e, i) => (
                  <li key={i} className="flex justify-between gap-4 py-2 text-slate-700 dark:text-slate-300">
                    <span className="min-w-0">{formatDate(e.date)} · {e.label}{e.description && `: ${e.description}`}</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{formatINR(e.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <EmailSetting />
    </div>
  );
}
