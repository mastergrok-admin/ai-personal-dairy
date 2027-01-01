import { describe, expect, it } from "vitest";
import type { CalendarEvent } from "@diary/shared";
import { planNotifications } from "@/lib/notifications";

const event = (date: string, title: string, amount: number | null): CalendarEvent => ({
  id: title, date, type: "loan_emi", title, amount, direction: "out", link: "/loans",
});

describe("planNotifications", () => {
  it("gives notice ahead and on the day, at 9 am, skipping the past", () => {
    const now = new Date(2027, 0, 4, 10);
    const planned = planNotifications([event("2027-02-01", "SBI EMI", 2600000), event("2027-01-05", "Card bill", null)], 2, now);
    expect(planned.map((n) => [n.id, n.title, n.body, n.at.getMonth() + 1, n.at.getDate(), n.at.getHours()])).toEqual([
      [1, "Card bill: today", "Loan EMI", 1, 5, 9],
      [2, "SBI EMI: in 2 days", "₹26,000", 1, 30, 9],
      [3, "SBI EMI: today", "₹26,000", 2, 1, 9],
    ]);
  });
});
