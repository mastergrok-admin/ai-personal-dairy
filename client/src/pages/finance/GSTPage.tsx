import { useState, type FormEvent } from "react";
import { Store } from "lucide-react";
import toast from "react-hot-toast";
import type { BusinessProfileResponse, GSTEntryResponse, GSTSummaryResponse } from "@diary/shared";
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

const AMOUNTS = [
  ["turnover", "Turnover"],
  ["taxableValue", "Taxable value"],
  ["cgst", "CGST"],
  ["sgst", "SGST"],
  ["igst", "IGST"],
  ["itcClaimed", "Input tax credit"],
] as const;
type AmountKey = (typeof AMOUNTS)[number][0];
const emptyAmounts = Object.fromEntries(AMOUNTS.map(([k]) => [k, ""])) as Record<AmountKey, string>;
const FISCAL_YEARS = recentFiscalYears();

function dueDate(entry: GSTEntryResponse): Date {
  return new Date(entry.year, entry.month, 20); // 20th of the following month
}

export default function GSTPage() {
  const [fiscalYear, setFiscalYear] = useState(FISCAL_YEARS[0]);
  const profile = useApiData<BusinessProfileResponse | null>("/gst/profile");
  const summary = useApiData<GSTSummaryResponse>(`/gst/summary?fiscalYear=${fiscalYear}`);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({ businessName: "", gstNumber: "", isComposition: false });
  const [entryOpen, setEntryOpen] = useState(false);
  const [editing, setEditing] = useState<GSTEntryResponse | null>(null);
  const [period, setPeriod] = useState("");
  const [amounts, setAmounts] = useState(emptyAmounts);
  const [saving, setSaving] = useState(false);

  const num = (key: AmountKey) => Number(amounts[key]) || 0;
  const netPayable = Math.max(0, num("cgst") + num("sgst") + num("igst") - num("itcClaimed"));

  function openProfile() {
    setProfileForm({
      businessName: profile.data?.businessName ?? "",
      gstNumber: profile.data?.gstNumber ?? "",
      isComposition: profile.data?.isComposition ?? false,
    });
    setProfileOpen(true);
  }

  function openEntry(entry: GSTEntryResponse | null) {
    setEditing(entry);
    setPeriod(entry ? `${entry.year}-${String(entry.month).padStart(2, "0")}` : todayInput().slice(0, 7));
    setAmounts(
      entry
        ? (Object.fromEntries(AMOUNTS.map(([k]) => [k, toRupeeInput(entry[k])])) as Record<AmountKey, string>)
        : emptyAmounts,
    );
    setEntryOpen(true);
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await apiResult("/gst/profile", { method: "PUT", body: JSON.stringify(profileForm) });
    setSaving(false);
    if (!res.success) return;
    toast.success("Business details saved");
    setProfileOpen(false);
    profile.reload();
  }

  async function saveEntry(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const [year, month] = period.split("-").map(Number);
    const body = {
      ...(editing ? {} : { month, year }),
      ...Object.fromEntries(AMOUNTS.map(([k]) => [k, num(k)])),
    };
    const res = await apiResult(editing ? `/gst/entries/${editing.id}` : "/gst/entries", {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify(body),
      silent: true,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error.includes("already exists") ? "You already have an entry for that month" : res.error);
      return;
    }
    toast.success(editing ? "Entry updated" : "Entry added");
    setEntryOpen(false);
    summary.reload();
  }

  async function toggleFiled(entry: GSTEntryResponse) {
    const res = await apiResult(`/gst/entries/${entry.id}`, {
      method: "PUT",
      body: JSON.stringify({ filed: !entry.filed }),
    });
    if (res.success) summary.reload();
  }

  async function handleDelete(entry: GSTEntryResponse) {
    if (!confirm(`Delete the ${monthLabel(entry.month, entry.year)} entry?`)) return;
    const res = await apiResult(`/gst/entries/${entry.id}`, { method: "DELETE" });
    if (res.success) summary.reload();
  }

  const s = summary.data;
  const today = new Date(new Date().toDateString());

  return (
    <div className={pageCls}>
      <PageHeader
        title="GST"
        description={
          profile.data
            ? [profile.data.businessName, profile.data.gstNumber, profile.data.isComposition && "Composition scheme"].filter(Boolean).join(" · ")
            : "Monthly turnover, tax and filing status for your business."
        }
      >
        {profile.data && (
          <>
            <select aria-label="Financial year" className={cn(inputCls, "w-auto")} value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)}>
              {FISCAL_YEARS.map((fy) => <option key={fy} value={fy}>FY {fy}</option>)}
            </select>
            <button type="button" onClick={openProfile} className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-white dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
              Business details
            </button>
            <ShimmerButton onClick={() => openEntry(null)}>Add month</ShimmerButton>
          </>
        )}
      </PageHeader>

      {profile.loading || summary.loading ? (
        <PageSkeleton />
      ) : !profile.data ? (
        <EmptyState
          icon={Store}
          title="Set up your business"
          text="Add your business details to track GST. Filing dates will also appear on your calendar."
          action={<ShimmerButton onClick={openProfile}>Add business details</ShimmerButton>}
        />
      ) : !s?.entries.length ? (
        <EmptyState icon={Store} title={`No entries for FY ${fiscalYear}`} text="Add a month to record turnover and tax collected." />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Turnover" value={formatINR(s.totalTurnover)} />
            <StatCard label="Tax collected" value={formatINR(s.totalCgst + s.totalSgst + s.totalIgst)} />
            <StatCard label="Net GST payable" value={formatINR(s.totalNetGstPayable)} hint={`After ${formatINR(s.totalItcClaimed)} credit`} />
            <StatCard label="Filed" value={`${s.monthsFiled} of ${s.entries.length}`} />
          </div>
          <div className={cn(cardCls, "relative overflow-x-auto")}>
            <table className="stack-table w-full text-left">
              <thead className="border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className={thCls}>Month</th>
                  <th className={cn(thCls, "text-right")}>Turnover</th>
                  <th className={cn(thCls, "text-right")}>Tax</th>
                  <th className={cn(thCls, "text-right")}>Credit</th>
                  <th className={cn(thCls, "text-right")}>Net payable</th>
                  <th className={thCls}>Status</th>
                  <th className={thCls}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {s.entries.map((entry) => {
                  const label = monthLabel(entry.month, entry.year);
                  const late = !profile.data?.isComposition && !entry.filed && dueDate(entry) < today;
                  return (
                    <tr key={entry.id}>
                      <td className={cn(tdCls, "font-medium text-slate-900 dark:text-white")}>{label}</td>
                      <td data-label="Turnover" className={cn(tdCls, "text-right tabular-nums")}>{formatINR(entry.turnover)}</td>
                      <td data-label="Tax" className={cn(tdCls, "text-right tabular-nums")}>{formatINR(entry.cgst + entry.sgst + entry.igst)}</td>
                      <td data-label="Credit" className={cn(tdCls, "text-right tabular-nums")}>{formatINR(entry.itcClaimed)}</td>
                      <td data-label="Net payable" className={cn(tdCls, "text-right font-semibold tabular-nums")}>{formatINR(entry.netGstPayable)}</td>
                      <td data-label="Status" className={tdCls}>
                        <label className="flex items-center gap-2">
                          <input type="checkbox" checked={entry.filed} onChange={() => toggleFiled(entry)} aria-label={`${label} return filed`} />
                          {entry.filed ? "Filed" : late ? <span className="font-medium text-red-600 dark:text-red-400">Filing overdue</span> : "Not filed"}
                        </label>
                      </td>
                      <td className={tdCls}>
                        <RowActions name={`${label} entry`} onEdit={() => openEntry(entry)} onDelete={() => handleDelete(entry)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal open={profileOpen} onClose={() => setProfileOpen(false)} title="Business details">
        <form onSubmit={saveProfile} className="grid gap-4">
          <Field label="Business name">
            <input className={inputCls} required maxLength={200} value={profileForm.businessName} onChange={(e) => setProfileForm({ ...profileForm, businessName: e.target.value })} />
          </Field>
          <Field label="GSTIN" hint="15 characters, optional">
            <input className={inputCls} minLength={15} maxLength={15} value={profileForm.gstNumber} onChange={(e) => setProfileForm({ ...profileForm, gstNumber: e.target.value.toUpperCase() })} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={profileForm.isComposition} onChange={(e) => setProfileForm({ ...profileForm, isComposition: e.target.checked })} />
            Registered under the composition scheme
          </label>
          <FormActions saving={saving} onCancel={() => setProfileOpen(false)} />
        </form>
      </Modal>

      <Modal open={entryOpen} onClose={() => setEntryOpen(false)} title={editing ? "Edit month" : "Add month"} className="sm:max-w-lg">
        <form onSubmit={saveEntry} className={formGridCls}>
          <Field label="Month" className="sm:col-span-2">
            <input className={inputCls} type="month" required disabled={!!editing} pattern="\d{4}-\d{2}" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </Field>
          {AMOUNTS.map(([key, label]) => (
            <Field key={key} label={`${label} (₹)`}>
              <input
                className={inputCls}
                type="number"
                min="0"
                step="0.01"
                required={key === "turnover" || key === "taxableValue"}
                value={amounts[key]}
                onChange={(e) => setAmounts((a) => ({ ...a, [key]: e.target.value }))}
              />
            </Field>
          ))}
          <p className="text-sm text-slate-700 dark:text-slate-300 sm:col-span-2">
            Net payable: <span className="font-semibold">{formatINR(netPayable * 100)}</span>
          </p>
          <FormActions saving={saving} onCancel={() => setEntryOpen(false)} />
        </form>
      </Modal>
    </div>
  );
}
