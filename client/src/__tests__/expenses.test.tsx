import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QuickAddExpense } from "@/components/features/expenses/QuickAddExpense";
import { apiResult } from "@/services/api";
import { rankCategories } from "@/utils/expenses";

vi.mock("@/services/api", () => ({ apiResult: vi.fn() }));
vi.mock("@/utils/budget", () => ({ warnAboutBudget: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { name: "Asha" } }) }));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("rankCategories", () => {
  it("orders by amount and compares with the previous month", () => {
    const ranking = rankCategories(
      { month: 2, year: 2027, totalPaise: 400, byCategory: { fuel: 100, rent: 300 } },
      { month: 1, year: 2027, totalPaise: 650, byCategory: { fuel: 150, medical: 500 } },
    );
    expect(ranking).toEqual([
      { category: "rent", amount: 300, percent: 75, change: 300 },
      { category: "fuel", amount: 100, percent: 25, change: -50 },
    ]);
  });
});

describe("QuickAddExpense", () => {
  // Submitted directly: happy-dom's step check rejects decimals that browsers accept
  const submit = () => fireEvent.submit(screen.getByRole("button", { name: "Add expense" }).closest("form")!);

  it("creates the user as a family member on their first expense", async () => {
    vi.mocked(apiResult)
      .mockResolvedValueOnce({ success: true, data: { id: "me" } })
      .mockResolvedValueOnce({ success: true, data: { id: "e1" } });
    const onAdded = vi.fn();
    render(<QuickAddExpense members={[]} frequentCategories={[]} onAdded={onAdded} />);

    fireEvent.change(screen.getByLabelText("Amount (₹)"), { target: { value: "120.50" } });
    fireEvent.click(screen.getByLabelText("Fuel"));
    submit();

    await waitFor(() => expect(onAdded).toHaveBeenCalledWith({ id: "e1" }));
    const [endpoint, options] = vi.mocked(apiResult).mock.calls[1];
    expect(endpoint).toBe("/expenses");
    expect(JSON.parse(String(options?.body))).toMatchObject({ familyMemberId: "me", category: "fuel", amount: 120.5 });
  });

  it("asks for a category before saving", () => {
    render(<QuickAddExpense members={[]} frequentCategories={[]} onAdded={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Amount (₹)"), { target: { value: "10" } });
    submit();
    expect(apiResult).not.toHaveBeenCalled();
  });
});
