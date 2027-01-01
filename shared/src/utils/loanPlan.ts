/** Longest schedule worth computing; beyond this the EMI barely covers the interest. */
const MAX_MONTHS = 600;

export interface LoanSchedule {
  months: number;
  totalInterest: number; // paise
}

/** Months and interest left on a loan. Null when the payment never clears it. */
export function loanSchedule(
  outstanding: number, // paise
  annualRate: number, // percent
  monthlyPayment: number, // paise
): LoanSchedule | null {
  const rate = annualRate / 1200;
  let balance = outstanding;
  let totalInterest = 0;
  let months = 0;
  while (balance > 0.5) {
    const interest = balance * rate;
    if (monthlyPayment <= interest || months >= MAX_MONTHS) return null;
    balance = balance + interest - monthlyPayment;
    totalInterest += interest;
    months++;
  }
  return { months, totalInterest: Math.round(totalInterest) };
}

export interface ExtraPaymentPlan {
  before: LoanSchedule;
  after: LoanSchedule;
  interestSaved: number; // paise
  monthsSaved: number;
}

/** Effect of paying extra every month, a lump sum now, or both. Null if the EMI never clears the loan. */
export function planExtraPayments(
  loan: { outstanding: number; annualRate: number; emi: number },
  extra: { monthly: number; lumpSum: number },
): ExtraPaymentPlan | null {
  const before = loanSchedule(loan.outstanding, loan.annualRate, loan.emi);
  const after = loanSchedule(
    Math.max(0, loan.outstanding - extra.lumpSum),
    loan.annualRate,
    loan.emi + extra.monthly,
  );
  if (!before || !after) return null;
  return {
    before,
    after,
    interestSaved: before.totalInterest - after.totalInterest,
    monthsSaved: before.months - after.months,
  };
}

/** Standard EMI for a new loan, in paise. */
export function emiFor(principal: number, annualRate: number, months: number): number {
  const rate = annualRate / 1200;
  if (rate === 0) return Math.round(principal / months);
  const growth = (1 + rate) ** months;
  return Math.round((principal * rate * growth) / (growth - 1));
}
