import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AuthProvider, useAuth } from "@/hooks/useAuth";

function Status() {
  const { isLoading, user } = useAuth();
  return <p>{isLoading ? "loading" : (user?.name ?? "signed out")}</p>;
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("AuthProvider", () => {
  it("renews a session whose access token has expired", async () => {
    let renewed = false;
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith("/auth/refresh")) {
        renewed = true;
        return json(200, { success: true });
      }
      return renewed
        ? json(200, { success: true, data: { user: { name: "Asha" }, roles: [], permissions: [] } })
        : json(401, { success: false });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<AuthProvider><Status /></AuthProvider>);
    expect(await screen.findByText("Asha")).toBeTruthy();
  });

  it("is signed out when the session can't be renewed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(401, { success: false })));
    render(<AuthProvider><Status /></AuthProvider>);
    expect(await screen.findByText("signed out")).toBeTruthy();
  });
});
