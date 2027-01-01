import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SidebarLayout from "@/components/layout/SidebarLayout";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { name: "Me", email: "me@example.com", emailVerified: true },
    hasPermission: () => false,
    logout: vi.fn(),
  }),
}));
vi.mock("@/hooks/useAppLock", () => ({
  useAppLock: () => ({ available: false, enabled: false, name: "fingerprint" }),
}));
vi.mock("@/services/api", () => ({
  api: {},
  apiResult: async (endpoint: string) =>
    endpoint === "/family-members" ? { success: true, data: [] } : { success: false, error: "none" },
}));
vi.mock("@/hooks/useTheme", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));

beforeEach(() => localStorage.setItem("sidebarCollapsed", "true"));

describe("SidebarLayout on a phone", () => {
  it("has a tab bar, with Add opening the expense sheet", async () => {
    render(<MemoryRouter initialEntries={["/overview"]}><SidebarLayout /></MemoryRouter>);
    const tabs = within(screen.getByRole("navigation", { name: "Main" }));
    expect(tabs.getAllByRole("link").map((l) => l.textContent)).toEqual(["Home", "Expenses", "Calendar", "More"]);
    fireEvent.click(tabs.getByRole("button", { name: "Add expense" }));
    expect(await screen.findByLabelText("Amount (₹)")).toBeTruthy();
  });

  it("offers Back on screens that aren't tabs", () => {
    render(<MemoryRouter initialEntries={["/loans"]}><SidebarLayout /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  });

  it("opens search ready for typing", () => {
    render(<MemoryRouter><SidebarLayout /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(document.activeElement).toBe(screen.getByPlaceholderText(/Search pages/));
  });
});
