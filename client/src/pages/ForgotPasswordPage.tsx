import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Field } from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, inputCls } from "@/components/ui/styles";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    const res = await apiResult("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
    setSending(false);
    if (res.success) setSent(true);
  }

  return (
    <div className={cn(cardCls, "mx-auto mt-10 max-w-md p-6 sm:p-8")}>
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">
        {sent ? "Check your email" : "Forgot your password?"}
      </h1>
      {sent ? (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          If {email} has an account, a link to choose a new password is on its way. It expires in 1 hour.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-2 space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Enter your email and we&apos;ll send you a link to choose a new one.
          </p>
          <Field label="Email">
            <input className={inputCls} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <ShimmerButton type="submit" disabled={sending} className="w-full">
            {sending ? "Sending…" : "Send link"}
          </ShimmerButton>
        </form>
      )}
      <Link to="/login" className="mt-6 inline-block text-sm font-medium text-blue-600 hover:text-blue-500 dark:text-ocean-accent">
        Back to sign in
      </Link>
    </div>
  );
}
