import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { API_BASE_URL } from "@/services/api";

/** Emailed links open the app, but the server checks the token and then redirects back. */
function EmailLinkPage({ endpoint }: { endpoint: string }) {
  const [params] = useSearchParams();
  const token = params.get("token");

  useEffect(() => {
    if (token) window.location.replace(`${API_BASE_URL}${endpoint}?token=${encodeURIComponent(token)}`);
  }, [endpoint, token]);

  return (
    <p className="px-4 py-24 text-center text-slate-600 dark:text-slate-300">
      {token ? "One moment…" : "This link is incomplete. Open it again from your email."}
    </p>
  );
}

export default EmailLinkPage;
