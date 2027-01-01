import { useState } from "react";
import toast from "react-hot-toast";
import { cardCls, inputCls } from "@/components/ui/styles";
import { getNotificationSettings, saveNotificationSettings, type NotificationSettings } from "@/lib/notifications";
import { isNativeApp } from "@/lib/platform";
import { cn } from "@/lib/utils";

export function PhoneNotificationSettings() {
  const [settings, setSettings] = useState(getNotificationSettings);
  const [saving, setSaving] = useState(false);
  if (!isNativeApp) return null;

  async function save(changes: Partial<NotificationSettings>) {
    const next = { ...settings, ...changes };
    setSaving(true);
    try {
      if (await saveNotificationSettings(next)) setSettings(next);
      else toast.error("Allow notifications for FinDiary in your phone's settings, then try again");
    } catch (error) {
      console.error("Could not schedule notifications:", error);
      toast.error("Notifications could not be set up");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={cn(cardCls, "flex flex-wrap items-center justify-between gap-4 p-4")}>
      <label className="flex min-w-0 flex-1 basis-64 items-start gap-3">
        <input type="checkbox" className="mt-1" checked={settings.enabled} disabled={saving} onChange={(e) => void save({ enabled: e.target.checked })} />
        <span>
          <span className="block text-sm font-medium text-slate-900 dark:text-white">Notify me on this phone</span>
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            EMIs, card bills, premiums, maturities and more, at 9 am. Open the app now and then to keep them current.
          </span>
        </span>
      </label>
      {settings.enabled && (
        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          Notice
          <select value={settings.daysBefore} disabled={saving} onChange={(e) => void save({ daysBefore: Number(e.target.value) })} className={cn(inputCls, "w-auto")}>
            {[1, 2, 3, 5, 7].map((d) => <option key={d} value={d}>{d === 1 ? "1 day before" : `${d} days before`}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
