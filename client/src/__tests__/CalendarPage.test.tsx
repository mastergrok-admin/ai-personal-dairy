import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import CalendarPage from "@/pages/finance/CalendarPage";
import { apiResult } from "@/services/api";

vi.mock("@/services/api", () => ({ apiResult: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 10) });
  vi.mocked(apiResult).mockResolvedValue({
    success: true,
    data: {
      month: 12,
      year: 2026,
      totalOut: 500000,
      totalIn: 0,
      events: [
        { id: "loan_emi-1", date: "2026-12-05", type: "loan_emi", title: "SBI EMI", amount: 500000, direction: "out", link: "/loans" },
      ],
    },
  });
});

afterEach(() => vi.useRealTimers());

describe("CalendarPage", () => {
  it("lists events with a link to their section", async () => {
    render(<MemoryRouter><CalendarPage /></MemoryRouter>);
    const links = await screen.findAllByRole("link", { name: /SBI EMI/ });
    expect(links[0].getAttribute("href")).toBe("/loans");
  });

  it("rolls over to January when moving past December", async () => {
    render(<MemoryRouter><CalendarPage /></MemoryRouter>);
    await screen.findAllByText("SBI EMI");
    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    await waitFor(() => expect(apiResult).toHaveBeenLastCalledWith("/calendar?month=1&year=2027"));
  });
});
