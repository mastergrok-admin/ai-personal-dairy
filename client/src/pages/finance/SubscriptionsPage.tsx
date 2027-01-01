import { useState, type FormEvent } from "react";
import { Repeat } from "lucide-react";
import toast from "react-hot-toast";
import {
  BILLING_CYCLE_LABELS,
  SUBSCRIPTION_CATEGORY_LABELS,
  type BillingCycle,
  type SubscriptionCategory,
  type SubscriptionResponse,
  type SubscriptionSummaryResponse,
} from "@diary/shared";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState, Field, FormActions, PageHeader, PageSkeleton, RowActions, StatCard,
} from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, formGridCls, inputCls, pageCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { dateInputToIso, formatDate, formatINR, todayInput, toRupeeInput } from "@/utils/format";

const emptyForm = {
  name: "",
  category: "ott" as SubscriptionCategory,
  amount: "",
  billingCycle: "monthly" as BillingCycle,
  nextDueDate: "",
  autoPay: false,
  notes: "",
};

function dueLabel(days: number): string {
  if (days < 0) return `Overdue by ${-days} ${days === -1 ? "day" : "days"}`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

export default function SubscriptionsPage() {
  const list = useApiData<SubscriptionResponse[]>("/subscriptions");
  const summary = useApiData<SubscriptionSummaryResponse>("/subscriptions/summary");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SubscriptionResponse | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const reload = () => Promise.all([list.reload(), summary.reload()]);
  const set = (patch: Partial<typeof emptyForm>) => setForm((f) => ({ ...f, ...patch }));

  function openForm(sub: SubscriptionResponse | null) {
    setEditing(sub);
    setForm(
      sub
        ? {
            name: sub.name,
            category: sub.category,
            amount: toRupeeInput(sub.amount),
            billingCycle: sub.billingCycle,
            nextDueDate: sub.nextDueDate.slice(0, 10),
            autoPay: sub.autoPay,
            notes: sub.notes ?? "",
          }
        : { ...emptyForm, nextDueDate: todayInput() },
    );
    setOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { category, ...fields } = form;
    const body = {
      ...fields,
      ...(editing ? {} : { category }),
      amount: Number(form.amount),
      nextDueDate: dateInputToIso(form.nextDueDate),
    };
    const res = await apiResult(editing ? `/subscriptions/${editing.id}` : "/subscriptions", {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!res.success) return;
    toast.success(editing ? "Subscription updated" : "Subscription added");
    setOpen(false);
    reload();
  }

  async function handleRenew(sub: SubscriptionResponse) {
    const res = await apiResult<SubscriptionResponse>(`/subscriptions/${sub.id}/renew`, { method: "POST" });
    if (!res.success) return;
    toast.success(`Next due ${formatDate(res.data.nextDueDate)}`);
    reload();
  }

  async function handleDelete(sub: SubscriptionResponse) {
    if (!confirm(`Delete ${sub.name}?`)) return;
    const res = await apiResult(`/subscriptions/${sub.id}`, { method: "DELETE" });
    if (res.success) reload();
  }

  const subs = list.data ?? [];

  return (
    <div className={pageCls}>
      <PageHeader title="Subscriptions" description="Recurring bills and memberships.">
        <ShimmerButton onClick={() => openForm(null)}>Add subscription</ShimmerButton>
      </PageHeader>

      {list.loading ? (
        <PageSkeleton />
      ) : subs.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="No subscriptions yet"
          text="Add streaming, mobile, internet and utility bills to see what they cost you each month."
        />
      ) : (
        <>
          {summary.data && (
            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard label="Per month" value={formatINR(summary.data.totalMonthlySpend)} />
              <StatCard label="Per year" value={formatINR(summary.data.totalAnnualSpend)} />
              <StatCard label="Active" value={String(summary.data.count)} />
            </div>
          )}
          <ul className={cn(cardCls, "divide-y divide-slate-100 dark:divide-slate-700")}>
            {subs.map((sub) => (
              <li key={sub.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-medium text-slate-900 dark:text-white">{sub.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {SUBSCRIPTION_CATEGORY_LABELS[sub.category]}
                    {sub.autoPay && " · Auto-pay"}
                  </p>
                </div>
                <div className="basis-32">
                  <p className={cn("text-sm", sub.dueSoon ? "font-medium text-amber-700 dark:text-amber-400" : "text-slate-600 dark:text-slate-300")}>
                    {dueLabel(sub.daysUntilDue)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(sub.nextDueDate)}</p>
                </div>
                <div className="basis-28 sm:text-right">
                  <p className="font-semibold text-slate-900 dark:text-white">{formatINR(sub.amount)}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{BILLING_CYCLE_LABELS[sub.billingCycle]}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRenew(sub)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Mark paid
                </button>
                <RowActions name={sub.name} onEdit={() => openForm(sub)} onDelete={() => handleDelete(sub)} />
              </li>
            ))}
          </ul>
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit subscription" : "Add subscription"} className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className={formGridCls}>
          <Field label="Name" className="sm:col-span-2">
            <input className={inputCls} required maxLength={200} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Netflix" />
          </Field>
          <Field label="Category">
            <select className={inputCls} disabled={!!editing} value={form.category} onChange={(e) => set({ category: e.target.value as SubscriptionCategory })}>
              {Object.entries(SUBSCRIPTION_CATEGORY_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Billing cycle">
            <select className={inputCls} value={form.billingCycle} onChange={(e) => set({ billingCycle: e.target.value as BillingCycle })}>
              {Object.entries(BILLING_CYCLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Amount per cycle (₹)">
            <input className={inputCls} type="number" min="0" step="0.01" required value={form.amount} onChange={(e) => set({ amount: e.target.value })} />
          </Field>
          <Field label="Next due date">
            <input className={inputCls} type="date" required value={form.nextDueDate} onChange={(e) => set({ nextDueDate: e.target.value })} />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <input className={inputCls} maxLength={300} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 sm:col-span-2">
            <input type="checkbox" checked={form.autoPay} onChange={(e) => set({ autoPay: e.target.checked })} />
            Paid automatically
          </label>
          <FormActions saving={saving} onCancel={() => setOpen(false)} />
        </form>
      </Modal>
    </div>
  );
}
