import { useState } from "react";
import { Check, CircleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { assessPurchase, type MoneyPicture, type Verdict } from "@diary/shared";
import { Field, PageHeader, PageSkeleton } from "@/components/ui/page-kit";
import { cardCls, formGridCls, inputCls, pageCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { cn } from "@/lib/utils";
import { formatINR } from "@/utils/format";

const ANSWERS: Record<Verdict, { title: string; cls: string }> = {
  yes: { title: "Yes, you can", cls: "text-emerald-700 dark:text-emerald-400" },
  careful: { title: "It would be tight", cls: "text-amber-700 dark:text-amber-400" },
  no: { title: "Not right now", cls: "text-red-600 dark:text-red-400" },
};

export default function AffordPage() {
  const { data: picture, loading } = useApiData<MoneyPicture>("/planning/picture");
  const [price, setPrice] = useState("");
  const [onLoan, setOnLoan] = useState(false);
  const [months, setMonths] = useState("12");
  const [rate, setRate] = useState("12");

  const amount = Number(price) * 100;
  const loan = onLoan ? { months: Math.round(Number(months)), annualRate: Number(rate) } : undefined;
  const ready = picture && amount > 0 && (!loan || (loan.months >= 1 && loan.annualRate >= 0));
  const result = ready ? assessPurchase(amount, picture, loan) : null;
  const hasRecords = picture && (picture.monthlyIncome > 0 || picture.cash > 0);

  return (
    <div className={pageCls}>
      <PageHeader title="Can I Afford It?" description="Checks a purchase against your income, bills, EMIs, goals and bank balance." />
      {loading ? (
        <PageSkeleton />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className={cn(cardCls, formGridCls, "p-5")}>
            <Field label="What does it cost? (₹)" className="sm:col-span-2">
              <input className={cn(inputCls, "text-2xl font-semibold")} type="number" inputMode="decimal" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
            </Field>
            <fieldset className="flex gap-6 text-sm text-slate-700 dark:text-slate-200 sm:col-span-2">
              <legend className="sr-only">How would you pay?</legend>
              <label className="flex items-center gap-2"><input type="radio" name="pay" checked={!onLoan} onChange={() => setOnLoan(false)} /> Pay in full</label>
              <label className="flex items-center gap-2"><input type="radio" name="pay" checked={onLoan} onChange={() => setOnLoan(true)} /> On EMI</label>
            </fieldset>
            {onLoan && (
              <>
                <Field label="Months"><input className={inputCls} type="number" inputMode="numeric" min="1" max="360" value={months} onChange={(e) => setMonths(e.target.value)} /></Field>
                <Field label="Interest (% a year)"><input className={inputCls} type="number" inputMode="decimal" min="0" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
              </>
            )}
          </div>

          <div className={cn(cardCls, "p-5")} aria-live="polite">
            {!hasRecords ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Add your <Link className="underline" to="/income">income</Link> and{" "}
                <Link className="underline" to="/bank-accounts">bank accounts</Link> first, so there is something to check against.
              </p>
            ) : !result ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">Enter a price to see the answer.</p>
            ) : (
              <>
                <h2 className={cn("text-2xl font-bold", ANSWERS[result.verdict].cls)}>{ANSWERS[result.verdict].title}</h2>
                {result.emi !== null && <p className="mt-1 text-slate-700 dark:text-slate-200">{formatINR(result.emi)} a month</p>}
                <ul className="mt-4 space-y-3 text-sm text-slate-700 dark:text-slate-200">
                  {result.reasons.map((reason) => (
                    <li key={reason.text} className="flex gap-2">
                      {reason.ok
                        ? <Check className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Fine" />
                        : <CircleAlert className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-label="Concern" />}
                      {reason.text}
                    </li>
                  ))}
                </ul>
                {result.monthsToSave !== null && (
                  <p className="mt-4 text-sm font-medium text-slate-900 dark:text-white">
                    Saving for about {result.monthsToSave} {result.monthsToSave === 1 ? "month" : "months"} first would make it comfortable.
                  </p>
                )}
              </>
            )}
          </div>

          {picture && hasRecords && (
            <dl className={cn(cardCls, "grid grid-cols-2 gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-3 lg:col-span-2")}>
              {([
                ["Income a month", picture.monthlyIncome],
                ["Spending a month", picture.monthlyExpenses],
                ["EMIs", picture.monthlyEmis],
                ["For goals", picture.monthlyGoals],
                ["In the bank", picture.cash],
                ["Due in 30 days", picture.upcoming],
              ] as const).map(([label, value]) => (
                <div key={label}>
                  <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                  <dd className="font-semibold text-slate-900 dark:text-white">{formatINR(value)}</dd>
                </div>
              ))}
              <p className="col-span-full text-xs text-slate-500 dark:text-slate-400">
                A guide, not financial advice. {picture.monthsOfData < 3 ? `Based on ${picture.monthsOfData} complete ${picture.monthsOfData === 1 ? "month" : "months"} of records, so it will improve as you add more. ` : "Averages are from the last 3 complete months. "}
                Emergency fund accounts are left out.
              </p>
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
