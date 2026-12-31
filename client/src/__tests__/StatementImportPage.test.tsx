// cspell:disable -- bank narration samples
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import StatementImportPage from "@/pages/finance/StatementImportPage";
import { apiResult } from "@/services/api";

vi.mock("@/services/api", () => ({ apiResult: vi.fn() }));

const CSV = [
  "Date,Narration,Debit,Credit",
  "05/12/2026,UPI SWIGGY,250.50,",
  "06/12/2026,CREDIT CARD PAYMENT,5000,",
  "07/12/2026,ACME SALARY,,50000",
  "08/12/2026,UPI FRIEND,,300",
].join("\n");

beforeEach(() => {
  vi.mocked(apiResult).mockReset();
  vi.mocked(apiResult).mockImplementation(async (endpoint) =>
    endpoint === "/family-members"
      ? { success: true, data: [{ id: "m1", name: "Me", relationship: "self" }] as never }
      : { success: true, data: { expensesCreated: 1, expensesSkipped: 0, incomeCreated: 1, incomeSkipped: [] } as never },
  );
});

describe("StatementImportPage", () => {
  it("previews a file and saves only spending and recognised income by default", async () => {
    render(<MemoryRouter><StatementImportPage /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Statement file"), {
      target: { files: [new File([CSV], "dec.csv", { type: "text/csv" })] },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Save 2 transactions" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Added 1 expense and 1 income entry"));
    const call = vi.mocked(apiResult).mock.calls.find(([endpoint]) => endpoint === "/statement-import");
    expect(JSON.parse(call![1]!.body as string)).toEqual({
      familyMemberId: "m1",
      expenses: [{ date: "2026-12-05", description: "UPI SWIGGY", amount: 250.5, category: "eating_out" }],
      income: [{ date: "2026-12-07", amount: 50000, source: "salary" }],
    });
  });
});
