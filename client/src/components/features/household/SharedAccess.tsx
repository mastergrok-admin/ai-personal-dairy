import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import type { HouseholdResponse, HouseholdRole } from "@diary/shared";
import { Modal } from "@/components/ui/modal";
import { Field, FormActions } from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, inputCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { useAuth } from "@/hooks/useAuth";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { formatDate } from "@/utils/format";

type MemberRole = Exclude<HouseholdRole, "owner">;
const ROLE_LABELS: Record<HouseholdRole, string> = { owner: "Owner", editor: "Can edit", viewer: "View only" };
const quietButton = "text-sm font-medium text-red-600 hover:underline dark:text-red-400";

/** Who can sign in and use these finances, and inviting more people. */
export function SharedAccess() {
  const { user, refreshAuth } = useAuth();
  const { data, reload } = useApiData<HouseholdResponse>("/household");
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("editor");
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState<{ link: string; emailed: boolean } | null>(null);
  if (!data) return null;
  const isOwner = data.role === "owner";

  async function invite(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await apiResult<{ link: string; emailed: boolean }>("/household/invites", {
      method: "POST",
      body: JSON.stringify({ email, role }),
    });
    setSaving(false);
    if (!res.success) return;
    setSent(res.data);
    reload();
  }

  async function change(path: string, method: "PUT" | "DELETE", body?: object) {
    const res = await apiResult(path, { method, body: body && JSON.stringify(body) });
    if (res.success) reload();
    return res.success;
  }

  async function leave(ownerName: string) {
    if (!confirm(`Stop sharing ${ownerName}'s finances? You'll go back to your own.`)) return;
    if (await change(`/household/members/${user!.id}`, "DELETE")) await refreshAuth();
  }

  async function shareLink(link: string) {
    try {
      if (navigator.share) await navigator.share({ title: "FinDiary invitation", url: link });
      else {
        await navigator.clipboard.writeText(link);
        toast.success("Link copied");
      }
    } catch {
      // closed without sharing; the link is on screen to copy by hand
    }
  }

  function close() {
    setOpen(false);
    setSent(null);
    setEmail("");
  }

  return (
    <section className={cn(cardCls, "p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900 dark:text-white">Shared access</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isOwner ? "Let family sign in with their own account and use these finances with you." : "People who use these finances."}
          </p>
        </div>
        {isOwner && <ShimmerButton onClick={() => setOpen(true)}>Invite someone</ShimmerButton>}
      </div>

      <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-700">
        {data.people.map((p) => (
          <li key={p.userId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                {p.name}{p.userId === user?.id && " (you)"}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{p.email}</p>
            </div>
            {isOwner && p.role !== "owner" ? (
              <>
                <select
                  aria-label={`Access for ${p.name}`}
                  className={cn(inputCls, "w-auto")}
                  value={p.role}
                  onChange={(e) => change(`/household/members/${p.userId}`, "PUT", { role: e.target.value })}
                >
                  <option value="editor">{ROLE_LABELS.editor}</option>
                  <option value="viewer">{ROLE_LABELS.viewer}</option>
                </select>
                <button
                  type="button"
                  className={quietButton}
                  onClick={() => confirm(`Remove ${p.name}'s access?`) && change(`/household/members/${p.userId}`, "DELETE")}
                >
                  Remove
                </button>
              </>
            ) : (
              <span className="text-sm text-slate-600 dark:text-slate-300">{ROLE_LABELS[p.role]}</span>
            )}
            {!isOwner && p.userId === user?.id && (
              <button type="button" className={quietButton} onClick={() => leave(data.people[0].name)}>Leave</button>
            )}
          </li>
        ))}
        {data.invites.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm text-slate-700 dark:text-slate-200">{i.email}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Invited, expires {formatDate(i.expiresAt)}</p>
            </div>
            <span className="text-sm text-slate-600 dark:text-slate-300">{ROLE_LABELS[i.role]}</span>
            <button type="button" className={quietButton} onClick={() => change(`/household/invites/${i.id}`, "DELETE")}>Cancel</button>
          </li>
        ))}
      </ul>

      <Modal open={open} onClose={close} title={sent ? "Invitation ready" : "Invite someone"}>
        {sent ? (
          <div className="space-y-4 text-sm text-slate-700 dark:text-slate-200">
            <p>
              {sent.emailed ? `We emailed ${email}. You can also send them this link yourself.` : `Send this link to ${email}, for example on WhatsApp.`}{" "}
              It only works for that email address and expires in 7 days.
            </p>
            <input aria-label="Invitation link" readOnly className={inputCls} value={sent.link} onFocus={(e) => e.target.select()} />
            <ShimmerButton className="w-full" onClick={() => shareLink(sent.link)}>Share link</ShimmerButton>
          </div>
        ) : (
          <form onSubmit={invite} className="space-y-4">
            <Field label="Their email">
              <input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field label="Access" hint={role === "editor" ? "Sees everything, and can add, change and delete" : "Sees everything, but can't change anything"}>
              <select className={inputCls} value={role} onChange={(e) => setRole(e.target.value as MemberRole)}>
                <option value="editor">{ROLE_LABELS.editor}</option>
                <option value="viewer">{ROLE_LABELS.viewer}</option>
              </select>
            </Field>
            <FormActions saving={saving} onCancel={close} />
          </form>
        )}
      </Modal>
    </section>
  );
}
