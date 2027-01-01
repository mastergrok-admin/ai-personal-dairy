import { useState, type FormEvent } from "react";
import { ChevronLeft, ChevronRight, Receipt } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type ExpenseResponse,
  type ExpenseSummaryResponse,
  type FamilyMemberResponse,
} from "@diary/shared";
import { CategoryRanking } from "@/components/features/expenses/CategoryRanking";
import { ColumnChart } from "@/components/features/expenses/ColumnChart";
import { QuickAddExpense } from "@/components/features/expenses/QuickAddExpense";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState, Field, FormActions, PageHeader, PageSkeleton, RowActions, StatCard,
} from "@/components/ui/page-kit";
import { cardCls, formGridCls, inputCls, pageCls } from "@/components/ui/styles";
import { useAuth } from "@/hooks/useAuth";
import { useApiData } from "@/hooks/useApiData";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { dateInputToIso, formatDate, formatINR, monthLabel, todayInput, toRupeeInput } from "@/utils/format";
import { EXPENSE_CATEGORIES, rankCategories } from "@/utils/expenses";

function groupByDay(expenses: ExpenseResponse[]) {
  const days = new Map<string, ExpenseResponse[]>();
  for (const e of expenses) {
    const day = e.date.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), e]);
  }
  return [...days].map(([day, items]) => ({
    day,
    items,
    total: items.reduce((s, e) => s + Number(e.amount), 0),
  }));
}

export default function ExpensesPage() {
  const { user } = useAuth();
  const today = todayInput();
  const [thisYear, thisMonth, dayOfMonth] = today.split("-").map(Number);
  const [{ month, year }, setPeriod] = useState({ month: thisMonth, year: thisYear });
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [editing, setEditing] = useState<ExpenseResponse | null>(null);
  const [form, setForm] = useState({ category: "other" as ExpenseCategory, amount: "", date: "", description: "" });
  const [saving, setSaving] = useState(false);

  const isCurrent = month === thisMonth && year === thisYear;
  const query = `month=${month}&year=${year}`;
  const list = useApiData<ExpenseResponse[]>(`/expenses?${query}`);
  const summary = useApiData<ExpenseSummaryResponse>(
    `/expenses/summary?${query}${isCurrent ? `&throughDay=${dayOfMonth}` : ""}`,
  );
  const members = useApiData<FamilyMemberResponse[]>("/family-members");

  const reload = () => Promise.all([list.reload(), summary.reload()]);

  function move(delta: number) {
    const d = new Date(year, month - 1 + delta, 1);
    setPeriod({ month: d.getMonth() + 1, year: d.getFullYear() });
    setCategory(null);
  }

  function handleAdded(expense: ExpenseResponse) {
    if (members.data?.length === 0) members.reload();
    const [y, m] = expense.date.split("-").map(Number);
    // Show the month it landed in, or refresh if that's already on screen
    if (m === month && y === year) reload();
    else setPeriod({ month: m, year: y });
  }

  function openEdit(e: ExpenseResponse) {
    setEditing(e);
    setForm({
      category: e.category,
      amount: toRupeeInput(Number(e.amount)),
      date: e.date.slice(0, 10),
      description: e.description ?? "",
    });
  }

  async function handleEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    const res = await apiResult(`/expenses/${editing.id}`, {
      method: "PUT",
      body: JSON.stringify({ ...form, amount: Number(form.amount), date: dateInputToIso(form.date) }),
    });
    setSaving(false);
    if (!res.success) return;
    toast.success("Expense updated");
    setEditing(null);
    reload();
  }

  async function handleDelete(e: ExpenseResponse) {
    if (!confirm(`Delete ${formatINR(Number(e.amount))} for ${EXPENSE_CATEGORY_LABELS[e.category]}?`)) return;
    const res = await apiResult(`/expenses/${e.id}`, { method: "DELETE" });
    if (res.success) reload();
  }

  const s = summary.data;
  const ranking = s ? rankCategories(s, s.previous) : [];
  const top = ranking[0];
  const previousName = s ? monthLabel(s.previous.month, s.previous.year) : "";
  const comparedTo = isCurrent ? `at this point in ${previousName}` : previousName;
  const change = s ? s.totalPaise - s.previous.totalPaise : 0;
  const daysCounted = isCurrent ? dayOfMonth : (s?.daily.length ?? 1);
  const days = groupByDay((list.data ?? []).filter((e) => !category || e.category === category));
  const navCls =
    "rounded-lg border border-slate-300 p-2 text-slate-600 hover:bg-white dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5";

  return (
    <div className={pageCls}>
      <PageHeader title="Expenses" description="Add what you spend each day and see where it goes.">
        <Link to="/expenses/import" className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-white dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
          Import statement
        </Link>
      </PageHeader>

      <div className="hidden lg:block">
        <QuickAddExpense members={members.data ?? []} frequentCategories={ranking.slice(0, 5).map((c) => c.category)} onAdded={handleAdded} />
      </div>

      <div className="flex items-center justify-center gap-3">
        <button type="button" className={navCls} onClick={() => move(-1)} aria-label="Previous month"><ChevronLeft className="h-5 w-5" /></button>
        <h2 aria-live="polite" className="min-w-40 text-center text-lg font-semibold text-slate-900 dark:text-white">{monthLabel(month, year, "long")}</h2>
        <button type="button" className={navCls} onClick={() => move(1)} aria-label="Next month"><ChevronRight className="h-5 w-5" /></button>
      </div>

      {list.loading || summary.loading ? (
        <PageSkeleton />
      ) : !s || s.totalPaise === 0 ? (
        <EmptyState icon={Receipt} title="Nothing spent this month" text="Add an expense, or import a bank statement." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label="Spent this month"
              value={formatINR(s.totalPaise)}
              hint={
                s.previous.totalPaise === 0
                  ? undefined
                  : `${formatINR(Math.abs(change))} ${change > 0 ? "more" : "less"} than ${comparedTo}`
              }
            />
            {isCurrent && <StatCard label="Today" value={formatINR(s.daily[dayOfMonth - 1])} />}
            <StatCard label="Average per day" value={formatINR(Math.round(s.totalPaise / daysCounted))} />
            {top && (
              <StatCard label="Most spent on" value={EXPENSE_CATEGORY_LABELS[top.category]} hint={`${formatINR(top.amount)}, ${Math.round(top.percent)}% of the total`} />
            )}
          </div>

          <div className="grid items-start gap-6 lg:grid-cols-2">
            <section className={cn(cardCls, "p-2 sm:p-3")}>
              <h2 className="px-3 pb-2 pt-2 font-semibold text-slate-900 dark:text-white">Where your money went</h2>
              <CategoryRanking ranking={ranking} selected={category} onSelect={setCategory} comparedTo={comparedTo} />
            </section>
            <section className={cn(cardCls, "space-y-8 p-5")}>
              <ColumnChart
                title={category ? `${EXPENSE_CATEGORY_LABELS[category]}, last 6 months` : "Last 6 months"}
                columns={s.trend.map((t) => ({
                  label: monthLabel(t.month, t.year),
                  tick: monthLabel(t.month, t.year).split(" ")[0],
                  value: category ? (t.byCategory[category] ?? 0) : t.totalPaise,
                  muted: t.month !== month || t.year !== year,
                }))}
              />
              {!category && (
                <ColumnChart
                  title="Day by day"
                  columns={s.daily.map((value, i) => ({
                    label: `${i + 1} ${monthLabel(month, year)}`,
                    tick: i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : undefined,
                    value,
                  }))}
                />
              )}
            </section>
          </div>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-900 dark:text-white">
                {category ? EXPENSE_CATEGORY_LABELS[category] : "All expenses"}
              </h2>
              {category && (
                <button type="button" onClick={() => setCategory(null)} className="text-sm font-medium text-blue-600 underline dark:text-ocean-accent">
                  Show all categories
                </button>
              )}
            </div>
            {days.map(({ day, items, total }) => (
              <div key={day} className={cardCls}>
                <div className="flex justify-between border-b border-slate-100 px-4 py-2 text-sm dark:border-slate-700">
                  <h3 className="font-medium text-slate-700 dark:text-slate-200">{day === today ? "Today" : formatDate(day)}</h3>
                  <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{formatINR(total)}</span>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                  {items.map((e) => (
                    <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">{EXPENSE_CATEGORY_LABELS[e.category]}</p>
                        <p className="break-words text-xs text-slate-500 dark:text-slate-400">
                          {[
                            e.description,
                            members.data && members.data.length > 1 && e.familyMember?.name,
                            e.addedBy && e.addedBy.id !== user?.id && `Added by ${e.addedBy.name}`,
                          ].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{formatINR(e.amount)}</span>
                      <RowActions name={`${EXPENSE_CATEGORY_LABELS[e.category]} ${formatINR(e.amount)}`} onEdit={() => openEdit(e)} onDelete={() => handleDelete(e)} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        </>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit expense">
        <form onSubmit={handleEdit} className={formGridCls}>
          <Field label="Amount (₹)">
            <input className={inputCls} type="number" min="0.01" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </Field>
          <Field label="Date">
            <input className={inputCls} type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Category" className="sm:col-span-2">
            <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}>
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{EXPENSE_CATEGORY_LABELS[c]}</option>)}
            </select>
          </Field>
          <Field label="Note" className="sm:col-span-2">
            <input className={inputCls} maxLength={200} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <FormActions saving={saving} onCancel={() => setEditing(null)} />
        </form>
      </Modal>
    </div>
  );
}
