import { useState } from "react";
import { planExtraPayments, type LoanResponse } from "@diary/shared";
import { Modal } from "@/components/ui/modal";
import { Field } from "@/components/ui/page-kit";
import { formGridCls, inputCls } from "@/components/ui/styles";
import { formatINR } from "@/utils/format";

function duration(months: number): string {
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts = [years && `${years} ${years === 1 ? "year" : "years"}`, rest && `${rest} ${rest === 1 ? "month" : "months"}`];
  return parts.filter(Boolean).join(" ") || "0 months";
}

/** Shows what paying more than the EMI saves. Nothing is changed or saved. */
export function LoanPlanner({ loan, onClose }: { loan: LoanResponse | null; onClose: () => void }) {
  const [monthly, setMonthly] = useState("5000");
  const [lumpSum, setLumpSum] = useState("");
  const plan =
    loan &&
    planExtraPayments(
      { outstanding: Number(loan.outstandingAmount), annualRate: loan.interestRate, emi: Number(loan.emiAmount) },
      { monthly: Math.max(0, Number(monthly) * 100), lumpSum: Math.max(0, Number(lumpSum) * 100) },
    );

  return (
    <Modal open={!!loan} onClose={onClose} title={`Pay off ${loan?.lenderName ?? ""} sooner`} className="sm:max-w-lg">
      <div className={formGridCls}>
        <Field label="Extra each month (₹)">
          <input className={inputCls} type="number" inputMode="decimal" min="0" value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </Field>
        <Field label="One payment now (₹)">
          <input className={inputCls} type="number" inputMode="decimal" min="0" value={lumpSum} onChange={(e) => setLumpSum(e.target.value)} />
        </Field>
        <div aria-live="polite" className="text-slate-700 dark:text-slate-200 sm:col-span-2">
          {plan ? (
            <>
              <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">Save {formatINR(plan.interestSaved)} in interest</p>
              <p className="mt-1">
                {plan.monthsSaved > 0 ? `Finish ${duration(plan.monthsSaved)} earlier, in ${duration(plan.after.months)}.` : `The loan still takes ${duration(plan.after.months)}.`}
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-slate-500 dark:text-slate-400">Interest left now</dt><dd className="font-semibold">{formatINR(plan.before.totalInterest)}</dd></div>
                <div><dt className="text-slate-500 dark:text-slate-400">Interest with this plan</dt><dd className="font-semibold">{formatINR(plan.after.totalInterest)}</dd></div>
              </dl>
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                Assumes the rate stays at {loan?.interestRate}%. Some lenders charge for early payment on fixed-rate loans, so check first.
              </p>
            </>
          ) : (
            <p>With these figures the EMI doesn&apos;t cover the interest, so the loan would never end. Check the outstanding amount, rate and EMI.</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
