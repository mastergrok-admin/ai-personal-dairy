import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { NewPasswordFields } from "@/components/features/auth/NewPasswordFields";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls } from "@/components/ui/styles";
import { useAuth } from "@/hooks/useAuth";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const [form, setForm] = useState({ password: "", confirm: "" });
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (form.password !== form.confirm) {
      toast.error("Passwords do not match");
      return;
    }
    setSaving(true);
    const res = await apiResult("/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, newPassword: form.password }),
    });
    setSaving(false);
    if (!res.success) return;
    toast.success("Password changed. Sign in with your new password");
    await refreshAuth(); // any session in this browser has been signed out
    navigate("/login", { replace: true });
  }

  return (
    <div className={cn(cardCls, "mx-auto mt-10 max-w-md p-6 sm:p-8")}>
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">Choose a new password</h1>
      {token ? (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <NewPasswordFields value={form} onChange={setForm} />
          <ShimmerButton type="submit" disabled={saving} className="w-full">
            {saving ? "Saving…" : "Save password"}
          </ShimmerButton>
        </form>
      ) : (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          This link is incomplete. Open it again from your email.
        </p>
      )}
      <Link to="/forgot-password" className="mt-6 inline-block text-sm font-medium text-blue-600 hover:text-blue-500 dark:text-ocean-accent">
        Request a new link
      </Link>
    </div>
  );
}
