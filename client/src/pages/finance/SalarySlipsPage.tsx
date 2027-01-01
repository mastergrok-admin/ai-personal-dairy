import { useState, type FormEvent } from "react";
import { Receipt } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import type { FamilyMemberResponse, SalarySlipResponse, SalarySlipSummaryResponse } from "@diary/shared";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState, Field, FormActions, PageHeader, PageSkeleton, RowActions, StatCard,
} from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, formGridCls, inputCls, pageCls, tdCls, thCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { formatINR, monthLabel, recentFiscalYears, todayInput, toRupeeInput } from "@/utils/format";

const EARNINGS = [
  ["basic", "Basic"],
  ["hra", "HRA"],
  ["specialAllow", "Special allowance"],
  ["otherAllow", "Other allowances"],
] as const;
const DEDUCTIONS = [
  ["pfDeduction", "Provident fund"],
  ["professionalTax", "Professional tax"],
  ["tdsDeducted", "Income tax (TDS)"],
  ["otherDeductions", "Other deductions"],
] as const;
const AMOUNT_KEYS = ["grossSalary", ...EARNINGS.map(([k]) => k), ...DEDUCTIONS.map(([k]) => k)] as const;
type AmountKey = (typeof AMOUNT_KEYS)[number];

const emptyAmounts = Object.fromEntries(AMOUNT_KEYS.map((k) => [k, ""])) as Record<AmountKey, string>;
const FISCAL_YEARS = recentFiscalYears();

export default function SalarySlipsPage() {
  const [fiscalYear, setFiscalYear] = useState(FISCAL_YEARS[0]);
  const list = useApiData<SalarySlipResponse[]>(`/salary-slips?fiscalYear=${fiscalYear}`);
  const summary = useApiData<SalarySlipSummaryResponse>(`/salary-slips/summary?fiscalYear=${fiscalYear}`);
  const { data: members, loading: membersLoading } = useApiData<FamilyMemberResponse[]>("/family-members");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SalarySlipResponse | null>(null);
  const [details, setDetails] = useState({ familyMemberId: "", period: "", employerName: "" });
  const [amounts, setAmounts] = useState(emptyAmounts);
  const [saving, setSaving] = useState(false);

  const slips = list.data ?? [];
  const num = (key: AmountKey) => Number(amounts[key]) || 0;
  const takeHome = num("grossSalary") - DEDUCTIONS.reduce((s, [k]) => s + num(k), 0);

  function openForm(slip: SalarySlipResponse | null) {
    // A new slip starts from the latest one, since pay rarely changes month to month
    const source = slip ?? slips[0];
    setEditing(slip);
    setDetails({
      familyMemberId: source?.familyMemberId ?? members?.[0]?.id ?? "",
      period: slip ? `${slip.year}-${String(slip.month).padStart(2, "0")}` : todayInput().slice(0, 7),
      employerName: source?.employerName ?? "",
    });
    setAmounts(
      source
        ? (Object.fromEntries(AMOUNT_KEYS.map((k) => [k, source[k] ? toRupeeInput(source[k]) : ""])) as Record<AmountKey, string>)
        : emptyAmounts,
    );
    setOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (takeHome < 0) {
      toast.error("Deductions are more than the gross salary");
      return;
    }
    setSaving(true);
    const [year, month] = details.period.split("-").map(Number);
    const body = {
      ...(editing ? {} : { familyMemberId: details.familyMemberId, month, year }),
      employerName: details.employerName,
      ...Object.fromEntries(AMOUNT_KEYS.map((k) => [k, num(k)])),
      netTakeHome: takeHome,
    };
    const res = await apiResult(editing ? `/salary-slips/${editing.id}` : "/salary-slips", {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify(body),
      silent: true,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error.includes("already exists") ? "This person already has a slip for that month" : res.error);
      return;
    }
    toast.success(editing ? "Salary slip updated" : "Salary slip added");
    setOpen(false);
    list.reload();
    summary.reload();
  }

  async function handleDelete(slip: SalarySlipResponse) {
    if (!confirm(`Delete the ${monthLabel(slip.month, slip.year)} slip?`)) return;
    const res = await apiResult(`/salary-slips/${slip.id}`, { method: "DELETE" });
    if (!res.success) return;
    list.reload();
    summary.reload();
  }

  const amountField = ([key, label]: readonly [AmountKey, string]) => (
    <Field key={key} label={`${label} (₹)`}>
      <input
        className={inputCls}
        type="number"
        min="0"
        step="0.01"
        required={key === "grossSalary"}
        value={amounts[key]}
        onChange={(e) => setAmounts((a) => ({ ...a, [key]: e.target.value }))}
      />
    </Field>
  );
  const noMembers = !membersLoading && !members?.length;

  return (
    <div className={pageCls}>
      <PageHeader title="Salary Slips" description="Monthly pay, deductions and TDS for each earner.">
        <select aria-label="Financial year" className={cn(inputCls, "w-auto")} value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)}>
          {FISCAL_YEARS.map((fy) => <option key={fy} value={fy}>FY {fy}</option>)}
        </select>
        {!noMembers && <ShimmerButton onClick={() => openForm(null)}>Add slip</ShimmerButton>}
      </PageHeader>

      {list.loading || membersLoading ? (
        <PageSkeleton />
      ) : noMembers ? (
        <EmptyState
          icon={Receipt}
          title="Add a family member first"
          text="Each slip belongs to someone in your family."
          action={<Link to="/family" className="text-sm font-medium text-blue-600 underline dark:text-ocean-accent">Go to Family</Link>}
        />
      ) : slips.length === 0 ? (
        <EmptyState icon={Receipt} title={`No slips for FY ${fiscalYear}`} text="Add a monthly slip to total up gross pay, PF and TDS for the year." />
      ) : (
        <>
          {summary.data && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Gross pay" value={formatINR(summary.data.totalGrossSalary)} />
              <StatCard label="TDS deducted" value={formatINR(summary.data.totalTdsDeducted)} hint="Compare with your Tax Planner estimate" />
              <StatCard label="Provident fund" value={formatINR(summary.data.totalPfDeduction)} />
              <StatCard label="Take-home" value={formatINR(summary.data.totalNetTakeHome)} />
            </div>
          )}
          <div className={cn(cardCls, "relative overflow-x-auto")}>
            <table className="stack-table w-full text-left">
              <thead className="border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className={thCls}>Month</th>
                  <th className={thCls}>Person</th>
                  <th className={thCls}>Employer</th>
                  <th className={cn(thCls, "text-right")}>Gross</th>
                  <th className={cn(thCls, "text-right")}>Deductions</th>
                  <th className={cn(thCls, "text-right")}>Take-home</th>
                  <th className={thCls}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {slips.map((slip) => (
                  <tr key={slip.id}>
                    <td className={cn(tdCls, "font-medium text-slate-900 dark:text-white")}>{monthLabel(slip.month, slip.year)}</td>
                    <td data-label="Person" className={tdCls}>{slip.familyMember?.name}</td>
                    <td data-label="Employer" className={tdCls}>{slip.employerName}</td>
                    <td data-label="Gross" className={cn(tdCls, "text-right tabular-nums")}>{formatINR(slip.grossSalary)}</td>
                    <td data-label="Deductions" className={cn(tdCls, "text-right tabular-nums")}>{formatINR(DEDUCTIONS.reduce((s, [k]) => s + slip[k], 0))}</td>
                    <td data-label="Take-home" className={cn(tdCls, "text-right font-semibold tabular-nums")}>{formatINR(slip.netTakeHome)}</td>
                    <td className={tdCls}>
                      <RowActions name={`${monthLabel(slip.month, slip.year)} slip`} onEdit={() => openForm(slip)} onDelete={() => handleDelete(slip)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit salary slip" : "Add salary slip"} className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className={formGridCls}>
          <Field label="Person">
            <select className={inputCls} required disabled={!!editing} value={details.familyMemberId} onChange={(e) => setDetails({ ...details, familyMemberId: e.target.value })}>
              {members?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
          <Field label="Month">
            <input className={inputCls} type="month" required disabled={!!editing} pattern="\d{4}-\d{2}" value={details.period} onChange={(e) => setDetails({ ...details, period: e.target.value })} />
          </Field>
          <Field label="Employer">
            <input className={inputCls} required maxLength={200} value={details.employerName} onChange={(e) => setDetails({ ...details, employerName: e.target.value })} />
          </Field>
          {amountField(["grossSalary", "Gross salary"])}
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white sm:col-span-2">Earnings breakdown (optional)</h3>
          {EARNINGS.map(amountField)}
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white sm:col-span-2">Deductions</h3>
          {DEDUCTIONS.map(amountField)}
          <p className="text-sm text-slate-700 dark:text-slate-300 sm:col-span-2">
            Take-home: <span className="font-semibold">{formatINR(takeHome * 100)}</span>
          </p>
          <FormActions saving={saving} onCancel={() => setOpen(false)} />
        </form>
      </Modal>
    </div>
  );
}
