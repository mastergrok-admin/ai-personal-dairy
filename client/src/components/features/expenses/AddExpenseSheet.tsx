import type { ExpenseSummaryResponse, FamilyMemberResponse } from "@diary/shared";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { todayInput } from "@/utils/format";
import { rankCategories } from "@/utils/expenses";
import { QuickAddExpense } from "./QuickAddExpense";

function SheetForm({ onAdded }: { onAdded: () => void }) {
  const [year, month] = todayInput().split("-").map(Number);
  const members = useApiData<FamilyMemberResponse[]>("/family-members");
  const summary = useApiData<ExpenseSummaryResponse>(`/expenses/summary?month=${month}&year=${year}`);
  if (members.loading || summary.loading) return <Skeleton className="h-80 w-full rounded-xl" />;

  // Early in a month there is little to go on, so last month's habits count too
  const s = summary.data;
  const frequent = s ? [...rankCategories(s, s.previous), ...rankCategories(s.previous, s)].map((c) => c.category) : [];
  return (
    <QuickAddExpense
      bare
      autoFocus
      members={members.data ?? []}
      frequentCategories={[...new Set(frequent)].slice(0, 5)}
      onAdded={onAdded}
    />
  );
}

/** Opened by the + in the tab bar, from any screen. */
export function AddExpenseSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Add expense">
      <SheetForm onAdded={onAdded} />
    </Modal>
  );
}
