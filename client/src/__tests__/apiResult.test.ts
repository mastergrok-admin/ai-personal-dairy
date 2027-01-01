import { afterEach, describe, expect, it, vi } from "vitest";
import toast from "react-hot-toast";
import { apiResult } from "@/services/api";

vi.mock("react-hot-toast", () => ({ default: { error: vi.fn(), success: vi.fn() } }));

function respond(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("apiResult", () => {
  it("requests under a single /api prefix and unwraps data", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(200, { success: true, data: [1] }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await apiResult("/goals")).toEqual({ success: true, data: [1] });
    expect(fetchMock.mock.calls[0][0]).toMatch(/[^/]\/api\/goals$/);
    expect(fetchMock.mock.calls[0][0]).not.toContain("/api/api");
  });

  it("returns and toasts failures instead of throwing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(409, { success: false, error: "Taken" })));
    expect(await apiResult("/goals")).toEqual({ success: false, error: "Taken" });
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Taken");
  });

  it("stays quiet when silent, including when offline", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect((await apiResult("/goals", { silent: true })).success).toBe(false);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("refreshes an expired session and retries", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(401, {}))
      .mockResolvedValueOnce(respond(200, {}))
      .mockResolvedValueOnce(respond(200, { success: true, data: "ok" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await apiResult("/goals")).toEqual({ success: true, data: "ok" });
    expect(fetchMock.mock.calls[1][0]).toContain("/auth/refresh");
  });

  describe("while the server wakes up", () => {
    async function callAfterGatewayError(method: string) {
      vi.useFakeTimers();
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response("<html>", { status: 504 }))
        .mockResolvedValue(respond(200, { success: true, data: "ok" }));
      vi.stubGlobal("fetch", fetchMock);
      const pending = apiResult("/goals", { method });
      await vi.runAllTimersAsync();
      const result = await pending;
      vi.useRealTimers();
      return { result, calls: fetchMock.mock.calls.length };
    }

    it("repeats reads", async () => {
      expect(await callAfterGatewayError("GET")).toEqual({ result: { success: true, data: "ok" }, calls: 2 });
    });

    it("never repeats writes", async () => {
      const { result, calls } = await callAfterGatewayError("POST");
      expect(result.success).toBe(false);
      expect(calls).toBe(1);
    });
  });
});
