import { useState } from "react";
import { RefreshCw } from "lucide-react";
import toast from "react-hot-toast";
import type { PriceUpdateResponse } from "@diary/shared";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";

export function UpdatePricesButton({ onUpdated }: { onUpdated: () => void }) {
  const [busy, setBusy] = useState(false);

  async function update() {
    setBusy(true);
    const res = await apiResult<PriceUpdateResponse>("/prices/update", { method: "POST" });
    setBusy(false);
    if (!res.success) return;
    const { funds, stocks, missing, failed } = res.data;
    if (failed.length > 0) toast.error(`Couldn't get ${failed.map((f) => (f === "funds" ? "fund" : "stock")).join(" or ")} prices. Try again later`);
    if (funds + stocks > 0) toast.success(`Updated ${funds + stocks} ${funds + stocks === 1 ? "holding" : "holdings"}`);
    if (missing.length > 0) toast(`Not updated:\n${missing.slice(0, 4).join("\n")}`, { duration: 7000 });
    onUpdated();
  }

  return (
    <button
      type="button"
      onClick={update}
      disabled={busy}
      className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-white disabled:opacity-60 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
    >
      <RefreshCw className={cn("h-4 w-4", busy && "animate-spin")} aria-hidden="true" />
      {busy ? "Updating…" : "Update prices"}
    </button>
  );
}
