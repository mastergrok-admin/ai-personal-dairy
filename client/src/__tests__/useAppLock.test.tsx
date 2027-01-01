import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppLockProvider, LOCK_AFTER_MS, useAppLock } from "@/hooks/useAppLock";
import { confirmIdentity } from "@/lib/biometrics";

const mocks = vi.hoisted(() => ({
  logout: vi.fn(),
  appState: { current: (_: { isActive: boolean }) => {} },
}));
vi.mock("@/lib/platform", () => ({ isNativeApp: true }));
vi.mock("@/lib/biometrics", () => ({
  checkBiometrics: async () => ({ available: true, name: "fingerprint" }),
  confirmIdentity: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ logout: mocks.logout }) }));
vi.mock("@capacitor/app", () => ({
  App: {
    addListener: async (_: string, listener: typeof mocks.appState.current) => {
      mocks.appState.current = listener;
      return { remove: () => {} };
    },
  },
}));

function Content() {
  const { enabled, enable } = useAppLock();
  return <button onClick={enable}>{enabled ? "Balance, lock on" : "Balance, lock off"}</button>;
}

const start = () => render(<AppLockProvider><Content /></AppLockProvider>);
const content = () => screen.queryByText(/^Balance/);
const lockScreen = () => screen.queryByRole("dialog", { name: "FinDiary is locked" });

beforeEach(() => {
  localStorage.clear();
  vi.mocked(confirmIdentity).mockReset();
  mocks.logout.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("App lock", () => {
  it("is off until turned on, which needs the fingerprint", async () => {
    start();
    expect(content()?.textContent).toBe("Balance, lock off");
    vi.mocked(confirmIdentity).mockResolvedValueOnce(false);
    await act(async () => fireEvent.click(content()!));
    expect(localStorage.getItem("appLock")).toBeNull();
    vi.mocked(confirmIdentity).mockResolvedValueOnce(true);
    await act(async () => fireEvent.click(content()!));
    expect(localStorage.getItem("appLock")).toBe("on");
    expect(content()?.textContent).toBe("Balance, lock on");
  });

  it("loads nothing until unlocked", async () => {
    localStorage.setItem("appLock", "on");
    vi.mocked(confirmIdentity).mockResolvedValueOnce(false);
    await act(async () => void start());
    expect(content()).toBeNull();
    vi.mocked(confirmIdentity).mockResolvedValueOnce(true);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: /Unlock/ })));
    expect(content()).not.toBeNull();
    expect(lockScreen()).toBeNull();
  });

  it("locks again only after a while in the background", async () => {
    localStorage.setItem("appLock", "on");
    vi.mocked(confirmIdentity).mockResolvedValueOnce(true).mockResolvedValue(false);
    await act(async () => void start());
    vi.useFakeTimers({ toFake: ["Date"] });
    const leaveFor = (ms: number) =>
      act(async () => {
        mocks.appState.current({ isActive: false });
        vi.setSystemTime(Date.now() + ms);
        mocks.appState.current({ isActive: true });
      });
    await leaveFor(LOCK_AFTER_MS - 1);
    expect(lockScreen()).toBeNull();
    await leaveFor(LOCK_AFTER_MS);
    expect(lockScreen()).not.toBeNull();
    expect(content()).not.toBeNull(); // kept, so a half-filled form survives
  });

  it("stays locked if signing out fails", async () => {
    localStorage.setItem("appLock", "on");
    vi.mocked(confirmIdentity).mockResolvedValue(false);
    await act(async () => void start());
    mocks.logout.mockRejectedValueOnce(new Error("offline"));
    await act(async () => fireEvent.click(screen.getByText("Sign in with password instead")));
    expect(lockScreen()).not.toBeNull();
    mocks.logout.mockResolvedValueOnce(undefined);
    await act(async () => fireEvent.click(screen.getByText("Sign in with password instead")));
    await waitFor(() => expect(lockScreen()).toBeNull());
    expect(localStorage.getItem("appLock")).toBeNull();
  });
});
