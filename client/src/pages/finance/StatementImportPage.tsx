import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { FileSpreadsheet } from "lucide-react";
import type { ExpenseCategory, FamilyMemberResponse, IncomeSource, StatementRow } from "@diary/shared";
import { EXPENSE_CATEGORY_LABELS, INCOME_SOURCE_LABELS, parseStatement } from "@diary/shared";
import { apiResult } from "@/services/api";
import { formatDate, formatINR } from "@/utils/format";
import { EmptyState, Field, PageHeader, StatCard } from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, inputCls, pageCls } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

const MAX_ROWS = 2000;

interface Row extends StatementRow {
  id: number;
  selected: boolean;
}

interface ImportResult {
  expensesCreated: number;
  expensesSkipped: number;
  incomeCreated: number;
  incomeSkipped: { source: IncomeSource; month: number; year: number }[];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function StatementImportPage() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [members, setMembers] = useState<FamilyMemberResponse[]>([]);
  const [familyMemberId, setFamilyMemberId] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);

  useEffect(() => {
    void apiResult<FamilyMemberResponse[]>("/family-members").then((res) => {
      if (!res.success) return;
      setMembers(res.data);
      setFamilyMemberId(res.data.find((m) => m.relationship === "self")?.id ?? res.data[0]?.id ?? "");
    });
  }, []);

  async function handleFile(file: File) {
    setResult(null);
    setRows([]);
    setSkipped(0);
    if (/\.(xlsx?|pdf)$/i.test(file.name) && /[\0\uFFFD]|^%PDF/.test((await file.text()).slice(0, 2000))) {
      toast.error("Excel and PDF files can't be read. Download the statement as CSV, or save it as CSV from Excel.");
      return;
    }
    try {
      const parsed = parseStatement(await file.text());
      if (parsed.rows.length === 0) {
        toast.error("No transactions with a clear debit or credit amount were found.");
        return;
      }
      if (parsed.rows.length > MAX_ROWS) {
        toast.error(`That file has ${parsed.rows.length} transactions. Import up to ${MAX_ROWS} at a time.`);
        return;
      }
      // Other credits start unselected: refunds and transfers in are not income
      setRows(
        parsed.rows.map((row, id) => ({
          ...row,
          id,
          selected: !row.likelyTransfer && (row.direction === "debit" || row.source !== "other"),
        })),
      );
      setSkipped(parsed.skipped);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not read that file.");
    }
  }

  function update(id: number, changes: Partial<Row>) {
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...changes } : r)));
  }

  const selected = rows.filter((r) => r.selected);
  const total = (direction: Row["direction"]) =>
    Math.round(selected.filter((r) => r.direction === direction).reduce((s, r) => s + r.amount * 100, 0));

  async function handleImport() {
    setSaving(true);
    const res = await apiResult<ImportResult>("/statement-import", {
      method: "POST",
      body: JSON.stringify({
        familyMemberId,
        expenses: selected
          .filter((r) => r.direction === "debit")
          .map(({ date, description, amount, category }) => ({ date, description, amount, category })),
        income: selected
          .filter((r) => r.direction === "credit")
          .map(({ date, amount, source }) => ({ date, amount, source })),
      }),
    });
    setSaving(false);
    if (!res.success) return;
    setResult(res.data);
    setRows([]);
    toast.success("Statement imported");
  }

  return (
    <div className={pageCls}>
      <PageHeader
        title="Import bank statement"
        description="Choose a CSV from your bank, check the transactions, then save the ones you want."
      >
        <Link to="/expenses" className="text-sm text-blue-600 hover:underline dark:text-blue-400">
          Back to expenses
        </Link>
      </PageHeader>

      <input
        ref={fileInput}
        type="file"
        accept=".csv,.tsv,.txt,.xls,text/csv"
        aria-label="Statement file"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // lets the same file be chosen again
          if (file) void handleFile(file);
        }}
      />

      {result && (
        <div role="status" className={cn(cardCls, "space-y-1 p-4 text-sm text-slate-700 dark:text-slate-300")}>
          <p className="font-medium text-slate-900 dark:text-white">
            Added {plural(result.expensesCreated, "expense")} and {result.incomeCreated} income {result.incomeCreated === 1 ? "entry" : "entries"}.
          </p>
          {result.expensesSkipped > 0 && <p>{plural(result.expensesSkipped, "expense")} skipped: already recorded.</p>}
          {result.incomeSkipped.map((i) => (
            <p key={`${i.source}-${i.year}-${i.month}`}>
              {INCOME_SOURCE_LABELS[i.source]} for {i.month}/{i.year} was already recorded, so it was not changed.
            </p>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No statement chosen"
          text="Download your statement as CSV from net banking. The file is read in your browser; only the transactions you save are sent."
          action={<ShimmerButton onClick={() => fileInput.current?.click()}>Choose file</ShimmerButton>}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Selected" value={`${selected.length} of ${rows.length}`} hint={skipped > 0 ? `${plural(skipped, "line")} had no clear amount` : undefined} />
            <StatCard label="Expenses" value={formatINR(total("debit"))} />
            <StatCard label="Income" value={formatINR(total("credit"))} hint="Added up by source and month" />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <Field label="Family member" className="w-full sm:w-60">
              <select value={familyMemberId} onChange={(e) => setFamilyMemberId(e.target.value)} className={inputCls}>
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => fileInput.current?.click()} className="text-sm text-slate-600 hover:underline dark:text-slate-300">
                Choose another file
              </button>
              <ShimmerButton onClick={() => void handleImport()} disabled={saving || selected.length === 0 || !familyMemberId}>
                {saving ? "Saving…" : `Save ${plural(selected.length, "transaction")}`}
              </ShimmerButton>
            </div>
          </div>

          <ul className={cn(cardCls, "divide-y divide-slate-200 dark:divide-slate-700")}>
            {rows.map((row) => (
              <li key={row.id} className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3", !row.selected && "opacity-60")}>
                <label className="flex min-w-0 flex-1 basis-60 items-start gap-3">
                  <input type="checkbox" checked={row.selected} onChange={(e) => update(row.id, { selected: e.target.checked })} className="mt-1" />
                  <span className="min-w-0">
                    <span className="block break-words text-sm text-slate-900 dark:text-slate-100">{row.description}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {formatDate(row.date)}{row.likelyTransfer ? " · Looks like a transfer or refund" : ""}
                    </span>
                  </span>
                </label>
                {row.direction === "debit" ? (
                  <select aria-label={`Category for ${row.description}`} value={row.category} onChange={(e) => update(row.id, { category: e.target.value as ExpenseCategory })} className={cn(inputCls, "w-44")}>
                    {Object.entries(EXPENSE_CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                ) : (
                  <select aria-label={`Income source for ${row.description}`} value={row.source} onChange={(e) => update(row.id, { source: e.target.value as IncomeSource })} className={cn(inputCls, "w-44")}>
                    {Object.entries(INCOME_SOURCE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                )}
                <span className={cn("w-28 text-right text-sm font-semibold", row.direction === "credit" ? "text-emerald-700 dark:text-emerald-400" : "text-slate-900 dark:text-white")}>
                  {row.direction === "credit" ? "+" : "−"}{formatINR(Math.round(row.amount * 100))}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export default StatementImportPage;
