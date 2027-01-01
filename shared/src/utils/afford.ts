import { formatINR } from "./currency";
import { emiFor } from "./loanPlan";

/** All amounts in paise. */
export interface MoneyPicture {
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyEmis: number;
  /** What goals need set aside each month */
  monthlyGoals: number;
  /** Bank balances, without the emergency fund */
  cash: number;
  /** Bills and payments due in the next 30 days */
  upcoming: number;
  /** Months of records behind the averages, 0-3 */
  monthsOfData: number;
}

export type Verdict = "yes" | "careful" | "no";

export interface AffordResult {
  verdict: Verdict;
  reasons: Array<{ ok: boolean; text: string }>;
  emi: number | null;
  /** When paying in full is out of reach: months of saving needed, or null if nothing is left to save */
  monthsToSave: number | null;
}

const SAFE_EMI_SHARE = 0.4;
const MAX_EMI_SHARE = 0.5;
const CUSHION_MONTHS = 1;

const worst = (a: Verdict, b: Verdict): Verdict => {
  const order: Verdict[] = ["yes", "careful", "no"];
  return order[Math.max(order.indexOf(a), order.indexOf(b))];
};

/** A rule-of-thumb check, not advice. Pay in full, or over `loan.months` at `loan.annualRate`. */
export function assessPurchase(
  price: number,
  picture: MoneyPicture,
  loan?: { months: number; annualRate: number },
): AffordResult {
  const { monthlyIncome, monthlyExpenses, monthlyEmis, monthlyGoals, cash, upcoming } = picture;
  const leftEachMonth = monthlyIncome - monthlyExpenses - monthlyEmis - monthlyGoals;
  const reasons: AffordResult["reasons"] = [];
  let verdict: Verdict = "yes";
  const check = (result: Verdict, text: string) => {
    reasons.push({ ok: result === "yes", text });
    verdict = worst(verdict, result);
  };

  if (loan) {
    const emi = emiFor(price, loan.annualRate, loan.months);
    const share = monthlyIncome > 0 ? (monthlyEmis + emi) / monthlyIncome : Infinity;
    check(
      share > MAX_EMI_SHARE ? "no" : share > SAFE_EMI_SHARE ? "careful" : "yes",
      monthlyIncome > 0
        ? `All your EMIs would take ${Math.round(share * 100)}% of your income. Under 40% is comfortable`
        : "There is no recent income recorded to pay an EMI from",
    );
    const left = leftEachMonth - emi;
    check(
      left < 0 ? "no" : left < monthlyIncome * 0.1 ? "careful" : "yes",
      left < 0
        ? `You would be short by ${formatINR(-left)} each month`
        : `You would have ${formatINR(left)} left each month after bills and goals`,
    );
    return { verdict, reasons, emi, monthsToSave: null };
  }

  const after = cash - upcoming - price;
  const cushion = (monthlyExpenses + monthlyEmis) * CUSHION_MONTHS;
  check(
    after < 0 ? "no" : after < cushion ? "careful" : "yes",
    after < 0
      ? `You would be ${formatINR(-after)} short after the next 30 days of bills`
      : `You would have ${formatINR(after)} in the bank after the next 30 days of bills`,
  );
  if (after >= 0 && after < cushion) {
    reasons.push({ ok: false, text: `That is less than a month of your usual spending, ${formatINR(cushion)}` });
  }
  check(
    leftEachMonth < 0 ? "careful" : "yes",
    leftEachMonth < 0
      ? `You already spend ${formatINR(-leftEachMonth)} more than you earn each month`
      : `You usually have ${formatINR(leftEachMonth)} left each month to rebuild your savings`,
  );
  const shortfall = price + cushion + upcoming - cash;
  return {
    verdict,
    reasons,
    emi: null,
    monthsToSave: verdict !== "yes" && shortfall > 0 && leftEachMonth > 0 ? Math.ceil(shortfall / leftEachMonth) : null,
  };
}
