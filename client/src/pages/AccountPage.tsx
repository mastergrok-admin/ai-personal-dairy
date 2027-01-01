import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import { NewPasswordFields } from "@/components/features/auth/NewPasswordFields";
import { Field, PageHeader } from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, inputCls, pageCls } from "@/components/ui/styles";
import { useAppLock } from "@/hooks/useAppLock";
import { useAuth } from "@/hooks/useAuth";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";

const emptyForm = { password: "", confirm: "" };

export default function AccountPage() {
  const { user } = useAuth();
  const lock = useAppLock();
  const [current, setCurrent] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (form.password !== form.confirm) {
      toast.error("Passwords do not match");
      return;
    }
    setSaving(true);
    const res = await apiResult("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword: current, newPassword: form.password }),
    });
    setSaving(false);
    if (!res.success) return;
    toast.success("Password changed. Your other devices are signed out");
    setCurrent("");
    setForm(emptyForm);
  }

  return (
    <div className={pageCls}>
      <PageHeader title="Account" description={user?.email} />
      {(lock.available || lock.enabled) && (
        <section className={cn(cardCls, "max-w-md p-5")}>
          <label className="flex items-center justify-between gap-4">
            <span>
              <span className="block font-semibold text-slate-900 dark:text-white">Unlock with your {lock.name}</span>
              <span className="mt-1 block text-sm text-slate-600 dark:text-slate-400">
                Asks when you open the app or come back after a minute. Your phone&apos;s PIN works too.
              </span>
            </span>
            <input
              type="checkbox"
              className="h-6 w-6 shrink-0"
              checked={lock.enabled}
              onChange={() => (lock.enabled ? lock.disable() : lock.enable())}
            />
          </label>
        </section>
      )}
      <section className={cn(cardCls, "max-w-md p-5")}>
        <h2 className="font-semibold text-slate-900 dark:text-white">Change password</h2>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <Field label="Current password">
            <input className={inputCls} type="password" required autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <NewPasswordFields value={form} onChange={setForm} />
          <ShimmerButton type="submit" disabled={saving}>{saving ? "Saving…" : "Change password"}</ShimmerButton>
        </form>
      </section>
    </div>
  );
}
