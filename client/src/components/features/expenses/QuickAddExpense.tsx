import { useRef, useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import {
  EXPENSE_CATEGORY_LABELS,
  type DetectedExpense,
  type ExpenseCategory,
  type ExpenseResponse,
  type FamilyMemberResponse,
} from "@diary/shared";
import { Field } from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, inputCls } from "@/components/ui/styles";
import { ReadExpense } from "./ReadExpense";
import { useAuth } from "@/hooks/useAuth";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { dateInputToIso, formatINR, todayInput } from "@/utils/format";
import { warnAboutBudget } from "@/utils/budget";
import { EXPENSE_CATEGORIES } from "@/utils/expenses";

const MEMBER_KEY = "expenseMember";

interface QuickAddExpenseProps {
  members: FamilyMemberResponse[];
  /** Shown first, so everyday categories are one tap away */
  frequentCategories: ExpenseCategory[];
  onAdded: (expense: ExpenseResponse) => void;
  /** Without its own card, for use inside a sheet */
  bare?: boolean;
  autoFocus?: boolean;
}

/** Amount, category, done. The date defaults to today and the person is remembered. */
export function QuickAddExpense({ members, frequentCategories, onAdded, bare, autoFocus }: QuickAddExpenseProps) {
  const { user } = useAuth();
  const amountRef = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(todayInput);
  const [memberId, setMemberId] = useState(() => localStorage.getItem(MEMBER_KEY) ?? "");
  const [saving, setSaving] = useState(false);

  const member = members.find((m) => m.id === memberId) ?? members.find((m) => m.relationship === "self") ?? members[0];
  const categories = [...new Set([...frequentCategories, ...EXPENSE_CATEGORIES])];

  /** Expenses belong to a family member; a new user shouldn't have to set one up first. */
  async function getMemberId(): Promise<string | null> {
    if (member) return member.id;
    const res = await apiResult<FamilyMemberResponse>("/family-members", {
      method: "POST",
      body: JSON.stringify({ name: user?.name || "Me", relationship: "self" }),
    });
    return res.success ? res.data.id : null;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!(Number(amount) > 0)) {
      toast.error("Enter an amount");
      return;
    }
    if (!category) {
      toast.error("Choose a category");
      return;
    }
    setSaving(true);
    const familyMemberId = await getMemberId();
    const res = familyMemberId
      ? await apiResult<ExpenseResponse>("/expenses", {
          method: "POST",
          body: JSON.stringify({
            familyMemberId,
            category,
            amount: Number(amount),
            date: dateInputToIso(date),
            description: description.trim() || undefined,
          }),
        })
      : null;
    setSaving(false);
    if (!familyMemberId || !res?.success) return;

    localStorage.setItem(MEMBER_KEY, familyMemberId);
    toast.success(`${formatINR(Number(amount) * 100)} added to ${EXPENSE_CATEGORY_LABELS[category]}`);
    // Keep the date and person: several expenses are often entered together
    setAmount("");
    setCategory(null);
    setDescription("");
    amountRef.current?.focus();
    onAdded(res.data);
    void warnAboutBudget(category);
  }

  function fillIn(found: DetectedExpense) {
    setAmount(String(found.amount));
    setDescription(found.description);
    setCategory(found.category === "other" ? null : found.category); // better asked than guessed
    if (found.date && found.date <= todayInput()) setDate(found.date);
    toast.success("Filled in. Check it, then add");
  }

  return (
    <form onSubmit={handleSubmit} className={cn("space-y-4", !bare && cn(cardCls, "p-4 sm:p-5"))}>
      <ReadExpense onRead={fillIn} />
      <Field label="Amount (₹)">
        <input
          ref={amountRef}
          autoFocus={autoFocus}
          className={cn(inputCls, "text-2xl font-semibold sm:max-w-xs")}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          placeholder="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Category</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <label
              key={c}
              className={cn(
                "cursor-pointer rounded-lg border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-blue-500",
                category === c
                  ? "border-blue-600 bg-blue-600 font-medium text-white dark:border-ocean-accent dark:bg-ocean-accent dark:text-slate-900"
                  : "border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-white/5",
              )}
            >
              <input type="radio" name="expense-category" className="sr-only" checked={category === c} onChange={() => setCategory(c)} />
              {EXPENSE_CATEGORY_LABELS[c]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Note (optional)">
          <input className={inputCls} maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Date">
          <input className={inputCls} type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {members.length > 1 && (
          <Field label="Spent by">
            <select className={inputCls} value={member?.id} onChange={(e) => setMemberId(e.target.value)}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
        )}
      </div>

      <ShimmerButton type="submit" disabled={saving} className="w-full py-2.5 sm:w-auto sm:px-8">
        {saving ? "Adding…" : "Add expense"}
      </ShimmerButton>
    </form>
  );
}
