import { useState, type FormEvent } from "react";
import { CalendarSync } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  EXPENSE_CATEGORY_LABELS,
  INCOME_SOURCE_LABELS,
  type ExpenseCategory,
  type FamilyMemberResponse,
  type IncomeSource,
  type MutualFundResponse,
  type RecurringEntryResponse,
  type RecurringKind,
} from "@diary/shared";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Field, FormActions, PageHeader, PageSkeleton, RowActions } from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, formGridCls, inputCls, pageCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { dateInputToIso, formatDate, formatINR, todayInput, toRupeeInput } from "@/utils/format";

const KIND_LABELS: Record<RecurringKind, string> = { expense: "Expense", income: "Income", sip: "SIP" };
const EVERY_LABELS: Record<number, string> = { 1: "Every month", 3: "Every 3 months", 6: "Every 6 months", 12: "Every year" };

const emptyForm = {
  kind: "expense" as RecurringKind,
  familyMemberId: "",
  expenseCategory: "rent" as ExpenseCategory,
  incomeSource: "salary" as IncomeSource,
  fundId: "",
  amount: "",
  description: "",
  everyMonths: 1,
  nextDate: "",
  endDate: "",
};

function nameOf(e: RecurringEntryResponse): string {
  if (e.kind === "sip") return `${e.fund?.fundName ?? "Mutual fund"} SIP`;
  return e.expenseCategory ? EXPENSE_CATEGORY_LABELS[e.expenseCategory] : INCOME_SOURCE_LABELS[e.incomeSource ?? "other"];
}

export default function RecurringPage() {
  const { data, loading, reload } = useApiData<RecurringEntryResponse[]>("/recurring");
  const { data: members, loading: membersLoading } = useApiData<FamilyMemberResponse[]>("/family-members");
  const { data: funds } = useApiData<MutualFundResponse[]>("/mutual-funds");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringEntryResponse | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<typeof emptyForm>) => setForm((f) => ({ ...f, ...patch }));

  function openForm(entry: RecurringEntryResponse | null) {
    setEditing(entry);
    setForm(
      entry
        ? {
            ...emptyForm,
            kind: entry.kind,
            amount: toRupeeInput(entry.amount),
            description: entry.description ?? "",
            endDate: entry.endDate?.slice(0, 10) ?? "",
          }
        : { ...emptyForm, familyMemberId: members?.[0]?.id ?? "", fundId: funds?.[0]?.id ?? "", nextDate: todayInput() },
    );
    setOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const common = {
      amount: Number(form.amount),
      description: form.description,
      endDate: form.endDate ? dateInputToIso(form.endDate) : null,
    };
    const body = editing
      ? common
      : {
          ...common,
          kind: form.kind,
          familyMemberId: form.familyMemberId,
          everyMonths: form.everyMonths,
          nextDate: dateInputToIso(form.nextDate),
          ...(form.kind === "expense" && { expenseCategory: form.expenseCategory }),
          ...(form.kind === "income" && { incomeSource: form.incomeSource }),
          ...(form.kind === "sip" && { fundId: form.fundId }),
        };
    const res = await apiResult(editing ? `/recurring/${editing.id}` : "/recurring", {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!res.success) return;
    toast.success(editing ? "Saved. Applies from the next one" : "Repeating entry added");
    setOpen(false);
    reload();
  }

  async function togglePaused(entry: RecurringEntryResponse) {
    const res = await apiResult(`/recurring/${entry.id}`, { method: "PUT", body: JSON.stringify({ isActive: !entry.isActive }) });
    if (res.success) reload();
  }

  async function handleDelete(entry: RecurringEntryResponse) {
    if (!confirm(`Stop ${nameOf(entry)}? Entries already added will stay.`)) return;
    const res = await apiResult(`/recurring/${entry.id}`, { method: "DELETE" });
    if (res.success) reload();
  }

  const noMembers = !membersLoading && !members?.length;
  return (
    <div className={pageCls}>
      <PageHeader title="Repeating" description="Rent, salary, school fees and SIPs, added for you on the day.">
        {!noMembers && <ShimmerButton onClick={() => openForm(null)}>Add repeating entry</ShimmerButton>}
      </PageHeader>

      {loading || membersLoading ? (
        <PageSkeleton />
      ) : noMembers ? (
        <EmptyState
          icon={CalendarSync}
          title="Add a family member first"
          text="Each entry belongs to someone in your family."
          action={<Link to="/family" className="text-sm font-medium text-blue-600 underline dark:text-ocean-accent">Go to Family</Link>}
        />
      ) : !data?.length ? (
        <EmptyState icon={CalendarSync} title="Nothing repeats yet" text="Set up an amount once, and it is added to your expenses, income or fund each time it's due." />
      ) : (
        <ul className={cn(cardCls, "divide-y divide-slate-100 dark:divide-slate-700")}>
          {data.map((entry) => (
            <li key={entry.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3", !entry.isActive && "opacity-60")}>
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-medium text-slate-900 dark:text-white">{nameOf(entry)}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {[entry.description, entry.familyMember?.name, EVERY_LABELS[entry.everyMonths]].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="basis-32">
                <p className={cn("font-semibold tabular-nums", entry.kind === "income" ? "text-emerald-700 dark:text-emerald-400" : "text-slate-900 dark:text-white")}>
                  {entry.kind === "income" && "+"}{formatINR(entry.amount)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{entry.isActive ? `Next ${formatDate(entry.nextDate)}` : "Paused"}</p>
              </div>
              <button
                type="button"
                onClick={() => togglePaused(entry)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {entry.isActive ? "Pause" : "Resume"}
              </button>
              <RowActions name={nameOf(entry)} onEdit={() => openForm(entry)} onDelete={() => handleDelete(entry)} />
            </li>
          ))}
        </ul>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Edit ${nameOf(editing)}` : "Add repeating entry"} className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className={formGridCls}>
          {!editing && (
            <>
              <Field label="Type">
                <select className={inputCls} value={form.kind} onChange={(e) => set({ kind: e.target.value as RecurringKind })}>
                  {Object.entries(KIND_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              {form.kind === "expense" && (
                <Field label="Category">
                  <select className={inputCls} value={form.expenseCategory} onChange={(e) => set({ expenseCategory: e.target.value as ExpenseCategory })}>
                    {Object.entries(EXPENSE_CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
              )}
              {form.kind === "income" && (
                <Field label="Source">
                  <select className={inputCls} value={form.incomeSource} onChange={(e) => set({ incomeSource: e.target.value as IncomeSource })}>
                    {Object.entries(INCOME_SOURCE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
              )}
              {form.kind === "sip" && (
                <Field label="Fund" hint={funds?.length ? undefined : "Add the fund under Investments first"}>
                  <select className={inputCls} required value={form.fundId} onChange={(e) => set({ fundId: e.target.value })}>
                    {funds?.map((f) => <option key={f.id} value={f.id}>{f.fundName}</option>)}
                  </select>
                </Field>
              )}
            </>
          )}
          <Field label="Amount (₹)">
            <input className={inputCls} type="number" inputMode="decimal" min="0.01" step="0.01" required value={form.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          {!editing && (
            <>
              <Field label="Repeats">
                <select className={inputCls} value={form.everyMonths} onChange={(e) => set({ everyMonths: Number(e.target.value) })}>
                  {Object.entries(EVERY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              <Field label="First date" hint="A past date adds the ones you missed">
                <input className={inputCls} type="date" required value={form.nextDate} onChange={(e) => set({ nextDate: e.target.value })} />
              </Field>
              <Field label="Person">
                <select className={inputCls} required value={form.familyMemberId} onChange={(e) => set({ familyMemberId: e.target.value })}>
                  {members?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </Field>
            </>
          )}
          <Field label="Last date (optional)">
            <input className={inputCls} type="date" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} />
          </Field>
          <Field label="Note (optional)">
            <input className={inputCls} maxLength={200} value={form.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
          <FormActions saving={saving} onCancel={() => setOpen(false)} />
        </form>
      </Modal>
    </div>
  );
}
