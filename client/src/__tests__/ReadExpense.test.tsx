import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ReadExpense } from "@/components/features/expenses/ReadExpense";

describe("ReadExpense", () => {
  it("reads a pasted bank message", () => {
    const onRead = vi.fn();
    render(<ReadExpense onRead={onRead} />);
    fireEvent.click(screen.getByRole("button", { name: "Paste SMS" }));
    fireEvent.paste(screen.getByLabelText(/Bank or UPI message/), {
      clipboardData: { getData: () => "Rs.450.00 debited from A/c XX1234 on 02-01-27 to VPA swiggy@icici" },
    });
    expect(onRead).toHaveBeenCalledWith(expect.objectContaining({ amount: 450, category: "eating_out", date: "2027-01-02" }));
  });
});
