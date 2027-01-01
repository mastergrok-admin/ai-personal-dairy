import { describe, expect, it } from "vitest";
import { assessPurchase, type MoneyPicture } from "../utils/afford";
import { emiFor, loanSchedule, planExtraPayments } from "../utils/loanPlan";

const LAKH = 100_000_00;

describe("loan planning", () => {
  it("matches the standard EMI formula", () => {
    // ₹50 lakh at 8.5% for 20 years is ₹43,391 a month
    expect(Math.round(emiFor(50 * LAKH, 8.5, 240) / 100)).toBe(43391);
    expect(emiFor(12 * LAKH, 0, 12)).toBe(LAKH);
  });

  it("agrees with the EMI on how long the loan runs", () => {
    const schedule = loanSchedule(50 * LAKH, 8.5, emiFor(50 * LAKH, 8.5, 240) + 1)!;
    expect(schedule.months).toBe(240);
    expect(Math.round(schedule.totalInterest / LAKH)).toBe(54);
  });

  it("shows what paying extra saves", () => {
    const loan = { outstanding: 50 * LAKH, annualRate: 8.5, emi: emiFor(50 * LAKH, 8.5, 240) + 1 };
    const plan = planExtraPayments(loan, { monthly: 5000_00, lumpSum: 0 })!;
    expect(plan.monthsSaved).toBeGreaterThan(40);
    expect(plan.interestSaved).toBe(plan.before.totalInterest - plan.after.totalInterest);
    expect(planExtraPayments(loan, { monthly: 0, lumpSum: 50 * LAKH })!.after).toEqual({ months: 0, totalInterest: 0 });
  });

  it("recognises an EMI that never clears the loan", () => {
    expect(loanSchedule(50 * LAKH, 12, 50_000_00)).toBeNull();
  });
});

describe("assessPurchase", () => {
  const picture: MoneyPicture = {
    monthlyIncome: LAKH, monthlyExpenses: 50_000_00, monthlyEmis: 10_000_00, monthlyGoals: 10_000_00,
    cash: 3 * LAKH, upcoming: 20_000_00, monthsOfData: 3,
  };

  it("approves what leaves a month's spending in the bank", () => {
    expect(assessPurchase(2 * LAKH, picture).verdict).toBe("yes");
  });

  it("warns when the cushion gets thin, and says how long saving takes", () => {
    const result = assessPurchase(2.5 * LAKH, picture);
    expect(result.verdict).toBe("careful");
    expect(result.monthsToSave).toBe(1); // 30,000 left each month, 30,000 short
  });

  it("refuses what the bank balance can't cover", () => {
    expect(assessPurchase(4 * LAKH, picture).verdict).toBe("no");
  });

  it("judges loans by their share of income", () => {
    expect(assessPurchase(1 * LAKH, picture, { months: 12, annualRate: 12 }).verdict).toBe("yes");
    const big = assessPurchase(20 * LAKH, picture, { months: 24, annualRate: 12 });
    expect(big.verdict).toBe("no");
    expect(big.emi).toBe(emiFor(20 * LAKH, 12, 24));
    expect(assessPurchase(LAKH, { ...picture, monthlyIncome: 0 }, { months: 12, annualRate: 12 }).verdict).toBe("no");
  });
});
