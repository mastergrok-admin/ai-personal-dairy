import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SidebarLayout from "@/components/layout/SidebarLayout";

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { name: "Me", email: "me@example.com", emailVerified: true },
    hasPermission: () => false,
    logout: vi.fn(),
  }),
}));
vi.mock("@/hooks/useTheme", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));

beforeEach(() => localStorage.setItem("sidebarCollapsed", "true"));

describe("SidebarLayout on a phone", () => {
  it("shows menu labels even when the desktop sidebar was collapsed", () => {
    render(<MemoryRouter><SidebarLayout /></MemoryRouter>);
    expect(screen.queryByText("Loans")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByText("Loans")).toBeTruthy();
  });

  it("opens search ready for typing", () => {
    render(<MemoryRouter><SidebarLayout /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(document.activeElement).toBe(screen.getByPlaceholderText(/Search pages/));
  });
});
