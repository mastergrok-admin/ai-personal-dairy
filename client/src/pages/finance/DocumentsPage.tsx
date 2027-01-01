import { useMemo, useState, type FormEvent } from "react";
import { FileText } from "lucide-react";
import toast from "react-hot-toast";
import {
  DOCUMENT_TYPE_LABELS,
  type DocumentRecordResponse,
  type DocumentType,
  type FamilyMemberResponse,
} from "@diary/shared";
import { Modal } from "@/components/ui/modal";
import { EmptyState, Field, FormActions, PageHeader, PageSkeleton, RowActions } from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, formGridCls, inputCls, pageCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { dateInputToIso, formatDate } from "@/utils/format";

const emptyForm = {
  familyMemberId: "",
  documentType: "pan_card" as DocumentType,
  name: "",
  referenceNumber: "",
  issueDate: "",
  expiryDate: "",
  physicalLocation: "",
  digitalHint: "",
  notes: "",
};

function ExpiryBadge({ doc }: { doc: DocumentRecordResponse }) {
  if (doc.daysUntilExpiry === null) return null;
  if (doc.expired) {
    return <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800 dark:bg-red-900/50 dark:text-red-200">Expired</span>;
  }
  if (doc.expiringSoon) {
    return (
      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900/50 dark:text-amber-200">
        {doc.daysUntilExpiry === 0 ? "Expires today" : `${doc.daysUntilExpiry} days left`}
      </span>
    );
  }
  return null;
}

export default function DocumentsPage() {
  const { data, loading, reload } = useApiData<DocumentRecordResponse[]>("/documents");
  const { data: members } = useApiData<FamilyMemberResponse[]>("/family-members");
  const [typeFilter, setTypeFilter] = useState<DocumentType | "">("");
  const [memberFilter, setMemberFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<DocumentRecordResponse | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const docs = useMemo(
    () =>
      (data ?? []).filter(
        (d) =>
          (!typeFilter || d.documentType === typeFilter) &&
          (!memberFilter || d.familyMemberId === memberFilter),
      ),
    [data, typeFilter, memberFilter],
  );
  const set = (patch: Partial<typeof emptyForm>) => setForm((f) => ({ ...f, ...patch }));

  function openForm(doc: DocumentRecordResponse | null) {
    setEditing(doc);
    setForm(
      doc
        ? {
            familyMemberId: doc.familyMemberId ?? "",
            documentType: doc.documentType,
            name: doc.name,
            referenceNumber: doc.referenceNumber ?? "",
            issueDate: doc.issueDate?.slice(0, 10) ?? "",
            expiryDate: doc.expiryDate?.slice(0, 10) ?? "",
            physicalLocation: doc.physicalLocation ?? "",
            digitalHint: doc.digitalHint ?? "",
            notes: doc.notes ?? "",
          }
        : emptyForm,
    );
    setOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { familyMemberId, documentType, issueDate, expiryDate, ...text } = form;
    // Clearing a date on edit has to be sent as null; on create it is simply left out
    const blank = editing ? null : undefined;
    const body = {
      ...text,
      issueDate: issueDate ? dateInputToIso(issueDate) : blank,
      expiryDate: expiryDate ? dateInputToIso(expiryDate) : blank,
      ...(editing ? {} : { documentType, familyMemberId: familyMemberId || undefined }),
    };
    const res = await apiResult(editing ? `/documents/${editing.id}` : "/documents", {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!res.success) return;
    toast.success(editing ? "Document updated" : "Document added");
    setOpen(false);
    reload();
  }

  async function handleDelete(doc: DocumentRecordResponse) {
    if (!confirm(`Delete the record for ${doc.name}?`)) return;
    const res = await apiResult(`/documents/${doc.id}`, { method: "DELETE" });
    if (res.success) reload();
  }

  return (
    <div className={pageCls}>
      <PageHeader title="Documents" description="Where your papers are and when they expire. Files are not uploaded.">
        <ShimmerButton onClick={() => openForm(null)}>Add document</ShimmerButton>
      </PageHeader>

      {loading ? (
        <PageSkeleton />
      ) : !data?.length ? (
        <EmptyState
          icon={FileText}
          title="No documents recorded"
          text="Note where each passport, licence or deed is kept, and get a warning 60 days before it expires."
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <select aria-label="Filter by type" className={cn(inputCls, "w-auto")} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as DocumentType | "")}>
              <option value="">All types</option>
              {Object.entries(DOCUMENT_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select aria-label="Filter by family member" className={cn(inputCls, "w-auto")} value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)}>
              <option value="">Everyone</option>
              {members?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          {docs.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">No documents match these filters.</p>}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {docs.map((doc) => (
              <li key={doc.id} className={cn(cardCls, "p-4")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{doc.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {DOCUMENT_TYPE_LABELS[doc.documentType]}
                      {doc.familyMember && ` · ${doc.familyMember.name}`}
                    </p>
                  </div>
                  <RowActions name={doc.name} onEdit={() => openForm(doc)} onDelete={() => handleDelete(doc)} />
                </div>
                <dl className="mt-3 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                  {doc.expiryDate && (
                    <div className="flex items-center gap-2">
                      <dt className="text-slate-500 dark:text-slate-400">Expires</dt>
                      <dd>{formatDate(doc.expiryDate)}</dd>
                      <ExpiryBadge doc={doc} />
                    </div>
                  )}
                  {[["Number", doc.referenceNumber], ["Kept in", doc.physicalLocation], ["Digital copy", doc.digitalHint], ["Notes", doc.notes]].map(
                    ([label, value]) =>
                      value && (
                        <div key={label} className="flex gap-2">
                          <dt className="shrink-0 text-slate-500 dark:text-slate-400">{label}</dt>
                          <dd className="min-w-0 break-words">{value}</dd>
                        </div>
                      ),
                  )}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit document" : "Add document"} className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className={formGridCls}>
          <Field label="Type">
            <select className={inputCls} disabled={!!editing} value={form.documentType} onChange={(e) => set({ documentType: e.target.value as DocumentType })}>
              {Object.entries(DOCUMENT_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Belongs to">
            <select className={inputCls} disabled={!!editing} value={form.familyMemberId} onChange={(e) => set({ familyMemberId: e.target.value })}>
              <option value="">Whole family</option>
              {members?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
          <Field label="Name" className="sm:col-span-2">
            <input className={inputCls} required maxLength={200} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Asha's passport" />
          </Field>
          <Field label="Document number" hint="For your safety, enter only the last 4 characters." className="sm:col-span-2">
            <input className={inputCls} maxLength={100} value={form.referenceNumber} onChange={(e) => set({ referenceNumber: e.target.value })} />
          </Field>
          <Field label="Issued on">
            <input className={inputCls} type="date" value={form.issueDate} onChange={(e) => set({ issueDate: e.target.value })} />
          </Field>
          <Field label="Expires on">
            <input className={inputCls} type="date" value={form.expiryDate} onChange={(e) => set({ expiryDate: e.target.value })} />
          </Field>
          <Field label="Kept in">
            <input className={inputCls} maxLength={300} value={form.physicalLocation} onChange={(e) => set({ physicalLocation: e.target.value })} placeholder="Bank locker" />
          </Field>
          <Field label="Digital copy">
            <input className={inputCls} maxLength={300} value={form.digitalHint} onChange={(e) => set({ digitalHint: e.target.value })} placeholder="DigiLocker" />
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <input className={inputCls} maxLength={500} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <FormActions saving={saving} onCancel={() => setOpen(false)} />
        </form>
      </Modal>
    </div>
  );
}
