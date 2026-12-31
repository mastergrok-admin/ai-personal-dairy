import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { EmailReminderSettings } from "@/components/features/reminders/EmailReminderSettings";
import { apiResult } from "@/services/api";

vi.mock("@/services/api", () => ({ apiResult: vi.fn() }));

const settings = { email: "a@b.in", emailVerified: true, enabled: false, daysBefore: 3 };
beforeEach(() => void vi.mocked(apiResult).mockReset());

describe("EmailReminderSettings", () => {
  it("turns reminders on", async () => {
    vi.mocked(apiResult).mockResolvedValue({ success: true, data: settings });
    render(<EmailReminderSettings />);
    fireEvent.click(await screen.findByRole("checkbox"));
    await waitFor(() =>
      expect(apiResult).toHaveBeenCalledWith("/reminders/email-settings", {
        method: "PUT",
        body: JSON.stringify({ enabled: true, daysBefore: 3 }),
      }),
    );
  });

  it("needs a verified email address", async () => {
    vi.mocked(apiResult).mockResolvedValue({ success: true, data: { ...settings, emailVerified: false } });
    render(<EmailReminderSettings />);
    expect((await screen.findByRole<HTMLInputElement>("checkbox")).disabled).toBe(true);
  });
});
