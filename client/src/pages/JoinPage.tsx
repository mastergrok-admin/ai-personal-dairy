import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls } from "@/components/ui/styles";
import { useAuth } from "@/hooks/useAuth";
import { forgetInvite, rememberInvite } from "@/lib/join";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";

interface Invite {
  email: string;
  role: "editor" | "viewer";
  ownerName: string;
}

const linkCls = "font-medium text-blue-600 underline dark:text-ocean-accent";

/** Opened from an invitation to share someone's finances. */
export default function JoinPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoading, refreshAuth, logout } = useAuth();
  const [invite, setInvite] = useState<Invite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    apiResult<Invite>(`/household/invites/preview?token=${encodeURIComponent(token)}`, { silent: true }).then((res) => {
      if (res.success) {
        setInvite(res.data);
        rememberInvite(token);
      } else {
        setError(res.error);
        forgetInvite();
      }
    });
  }, [token]);

  async function join() {
    setJoining(true);
    const res = await apiResult("/household/invites/accept", { method: "POST", body: JSON.stringify({ token }) });
    if (!res.success) {
      setJoining(false);
      return;
    }
    forgetInvite();
    await refreshAuth();
    toast.success(`You now share ${invite!.ownerName}'s finances`);
    navigate("/overview", { replace: true });
  }

  if (isLoading || (!invite && !error)) return <LoadingScreen />;

  const isRightAccount = user?.email.toLowerCase() === invite?.email;
  return (
    <div className={cn(cardCls, "mx-auto mt-10 max-w-md space-y-4 p-6 text-slate-700 dark:text-slate-200 sm:p-8")}>
      {invite ? (
        <>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Share {invite.ownerName}&apos;s finances</h1>
          <p className="text-sm">
            {invite.role === "editor"
              ? "You'll be able to see and update everything they track."
              : "You'll be able to see everything they track, but not change it."}
          </p>
          {isAuthenticated && isRightAccount && (
            <>
              <p className="text-sm">
                Anything in your own account is kept, but hidden while you share. You can leave at any time from the Family page.
              </p>
              <ShimmerButton onClick={join} disabled={joining} className="w-full">
                {joining ? "Joining…" : "Accept"}
              </ShimmerButton>
            </>
          )}
          {isAuthenticated && !isRightAccount && (
            <>
              <p className="text-sm">
                This invitation is for <strong>{invite.email}</strong>, but you are signed in as {user?.email}.
              </p>
              <ShimmerButton onClick={logout} className="w-full">Sign out and switch</ShimmerButton>
            </>
          )}
          {!isAuthenticated && (
            <p className="text-sm">
              <Link to="/login" className={linkCls}>Sign in</Link> or{" "}
              <Link to={`/register?email=${encodeURIComponent(invite.email)}`} className={linkCls}>create an account</Link>{" "}
              with <strong>{invite.email}</strong> to accept.
            </p>
          )}
        </>
      ) : (
        <>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Invitation not available</h1>
          <p className="text-sm">{error}</p>
          <Link to="/" className={linkCls}>Go to FinDiary</Link>
        </>
      )}
    </div>
  );
}
