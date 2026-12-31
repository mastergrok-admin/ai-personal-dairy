import { useState } from "react";
import toast from "react-hot-toast";
import { apiResult } from "@/services/api";
import { useApiData } from "@/hooks/useApiData";
import { cardCls, inputCls } from "@/components/ui/styles";
import { cn } from "@/lib/utils";

interface EmailSettings {
  email: string;
  emailVerified: boolean;
  enabled: boolean;
  daysBefore: number;
}

const ENDPOINT = "/reminders/email-settings";

export function EmailReminderSettings() {
  const { data, reload } = useApiData<EmailSettings>(ENDPOINT);
  const [saving, setSaving] = useState(false);
  if (!data) return null;

  async function save(changes: Partial<Pick<EmailSettings, "enabled" | "daysBefore">>) {
    setSaving(true);
    const { enabled, daysBefore } = { ...data!, ...changes };
    const res = await apiResult<EmailSettings>(ENDPOINT, {
      method: "PUT",
      body: JSON.stringify({ enabled, daysBefore }),
    });
    if (res.success) {
      toast.success(res.data.enabled ? "Email reminders are on" : "Email reminders are off");
      await reload();
    }
    setSaving(false);
  }

  return (
    <div className={cn(cardCls, "flex flex-wrap items-center justify-between gap-4 p-4")}>
      <label className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <input
          type="checkbox"
          className="mt-1"
          checked={data.enabled}
          disabled={saving || (!data.emailVerified && !data.enabled)}
          onChange={(e) => void save({ enabled: e.target.checked })}
        />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-slate-900 dark:text-white">Email me before things are due</span>
          <span className="block break-words text-xs text-slate-500 dark:text-slate-400">
            {data.emailVerified
              ? `Cards, EMIs, premiums, bills and expiries, sent to ${data.email}`
              : "Verify your email address to turn this on"}
          </span>
        </span>
      </label>
      {data.enabled && (
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          Notice
          <select
            value={data.daysBefore}
            disabled={saving}
            onChange={(e) => void save({ daysBefore: Number(e.target.value) })}
            className={cn(inputCls, "w-auto")}
          >
            {[1, 2, 3, 5, 7, 14].map((d) => (
              <option key={d} value={d}>{d === 1 ? "1 day before" : `${d} days before`}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
