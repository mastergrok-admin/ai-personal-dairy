import { Fragment, useState, type FormEvent } from "react";
import { CandlestickChart, ChevronDown, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import type {
  Exchange,
  FamilyMemberResponse,
  StockHoldingResponse,
  StockPortfolioSummary,
  StockTransactionType,
} from "@diary/shared";
import { UpdatePricesButton } from "@/components/features/investments/UpdatePricesButton";
import { Modal } from "@/components/ui/modal";
import {
  EmptyState, Field, FormActions, PageHeader, PageSkeleton, RowActions, StatCard,
} from "@/components/ui/page-kit";
import { ShimmerButton } from "@/components/ui/shimmer-button";
import { cardCls, formGridCls, inputCls, pageCls, tdCls, thCls } from "@/components/ui/styles";
import { useApiData } from "@/hooks/useApiData";
import { apiResult } from "@/services/api";
import { cn } from "@/lib/utils";
import { dateInputToIso, formatDate, formatINR, todayInput, toRupeeInput } from "@/utils/format";

const TX_LABELS: Record<StockTransactionType, string> = {
  buy: "Buy",
  sell: "Sell",
  dividend: "Dividend",
  bonus: "Bonus shares",
  split: "Split",
};
const QUANTITY_LABELS: Record<StockTransactionType, string> = {
  buy: "Shares",
  sell: "Shares",
  dividend: "Shares held",
  bonus: "Bonus shares received",
  split: "New shares per old share",
};

const emptyHolding = { familyMemberId: "", companyName: "", tickerSymbol: "", exchange: "nse" as Exchange, brokerName: "", currentPrice: "" };
const emptyTx = { type: "buy" as StockTransactionType, quantity: "", price: "", date: "", brokerage: "" };

/** Share prices keep their paise; formatINR drops them. */
function formatPrice(paise: number): string {
  return (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
}

function signed(paise: number): string {
  return paise > 0 ? `+${formatINR(paise)}` : formatINR(paise);
}

function plCls(value: number): string {
  if (value > 0) return "text-emerald-700 dark:text-emerald-400";
  if (value < 0) return "text-red-600 dark:text-red-400";
  return "";
}

const tone = (value: number) => (value > 0 ? "good" : value < 0 ? "bad" : "default");

export default function StocksPage() {
  const list = useApiData<StockHoldingResponse[]>("/stocks");
  const summary = useApiData<StockPortfolioSummary>("/stocks/summary");
  const { data: members, loading: membersLoading } = useApiData<FamilyMemberResponse[]>("/family-members");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [holdingOpen, setHoldingOpen] = useState(false);
  const [editing, setEditing] = useState<StockHoldingResponse | null>(null);
  const [holdingForm, setHoldingForm] = useState(emptyHolding);
  const [txFor, setTxFor] = useState<StockHoldingResponse | null>(null);
  const [txForm, setTxForm] = useState(emptyTx);
  const [saving, setSaving] = useState(false);

  const reload = () => Promise.all([list.reload(), summary.reload()]);
  const setHolding = (patch: Partial<typeof emptyHolding>) => setHoldingForm((f) => ({ ...f, ...patch }));
  const setTx = (patch: Partial<typeof emptyTx>) => setTxForm((f) => ({ ...f, ...patch }));

  function openHolding(h: StockHoldingResponse | null) {
    setEditing(h);
    setHoldingForm(
      h
        ? {
            familyMemberId: h.familyMemberId,
            companyName: h.companyName,
            tickerSymbol: h.tickerSymbol,
            exchange: h.exchange,
            brokerName: h.brokerName ?? "",
            currentPrice: toRupeeInput(h.currentPrice),
          }
        : { ...emptyHolding, familyMemberId: members?.[0]?.id ?? "" },
    );
    setHoldingOpen(true);
  }

  function openTx(h: StockHoldingResponse) {
    setTxFor(h);
    setTxForm({ ...emptyTx, date: todayInput() });
  }

  async function saveHolding(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { familyMemberId, tickerSymbol, exchange, ...rest } = holdingForm;
    const body = {
      ...rest,
      currentPrice: Number(holdingForm.currentPrice),
      ...(editing ? {} : { familyMemberId, tickerSymbol, exchange }),
    };
    const res = await apiResult<StockHoldingResponse>(editing ? `/stocks/${editing.id}` : "/stocks", {
      method: editing ? "PUT" : "POST",
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!res.success) return;
    setHoldingOpen(false);
    reload();
    if (editing) toast.success("Stock updated");
    else openTx(res.data); // a holding means nothing until its purchase is recorded
  }

  async function saveTx(e: FormEvent) {
    e.preventDefault();
    if (!txFor) return;
    setSaving(true);
    const hasPrice = txForm.type !== "bonus" && txForm.type !== "split";
    const res = await apiResult(`/stocks/${txFor.id}/transactions`, {
      method: "POST",
      body: JSON.stringify({
        type: txForm.type,
        quantity: Number(txForm.quantity),
        price: hasPrice ? Number(txForm.price) : 0,
        date: dateInputToIso(txForm.date),
        brokerage: Number(txForm.brokerage) || 0,
      }),
    });
    setSaving(false);
    if (!res.success) return;
    toast.success("Transaction added");
    setExpanded(txFor.id);
    setTxFor(null);
    reload();
  }

  async function remove(path: string, question: string) {
    if (!confirm(question)) return;
    const res = await apiResult(path, { method: "DELETE" });
    if (res.success) reload();
  }

  const holdings = list.data ?? [];
  const noMembers = !membersLoading && !members?.length;
  const s = summary.data;

  return (
    <div className={pageCls}>
      <PageHeader title="Stocks" description="Holdings at average cost. NSE closing prices update daily.">
        {holdings.length > 0 && <UpdatePricesButton onUpdated={reload} />}
        {!noMembers && <ShimmerButton onClick={() => openHolding(null)}>Add stock</ShimmerButton>}
      </PageHeader>

      {list.loading || membersLoading ? (
        <PageSkeleton />
      ) : noMembers ? (
        <EmptyState
          icon={CandlestickChart}
          title="Add a family member first"
          text="Each holding belongs to someone in your family."
          action={<Link to="/family" className="text-sm font-medium text-blue-600 underline dark:text-ocean-accent">Go to Family</Link>}
        />
      ) : holdings.length === 0 ? (
        <EmptyState icon={CandlestickChart} title="No stocks yet" text="Add a company, then record what you bought to see your gains." />
      ) : (
        <>
          {s && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Current value" value={formatINR(s.totalCurrentValue)} hint={`${formatINR(s.totalInvested)} invested`} />
              <StatCard label="Unrealized gain" value={signed(s.totalUnrealizedPL)} tone={tone(s.totalUnrealizedPL)} />
              <StatCard label="Realized gain" value={signed(s.totalRealizedPL)} tone={tone(s.totalRealizedPL)} />
              <StatCard label="Dividends" value={formatINR(s.totalDividends)} />
            </div>
          )}
          <div className={cn(cardCls, "relative overflow-x-auto")}>
            <table className="stack-table w-full text-left">
              <thead className="border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className={thCls}>Stock</th>
                  <th className={cn(thCls, "text-right")}>Shares</th>
                  <th className={cn(thCls, "text-right")}>Avg cost</th>
                  <th className={cn(thCls, "text-right")}>Price</th>
                  <th className={cn(thCls, "text-right")}>Value</th>
                  <th className={cn(thCls, "text-right")}>Gain</th>
                  <th className={thCls}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {holdings.map((h) => {
                  const isOpen = expanded === h.id;
                  return (
                    <Fragment key={h.id}>
                      <tr>
                        <td className={tdCls}>
                          <button type="button" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : h.id)} className="flex items-center gap-2 text-left">
                            {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                            <span>
                              <span className="block font-medium text-slate-900 dark:text-white">{h.companyName}</span>
                              <span className="block text-xs text-slate-500 dark:text-slate-400">
                                {h.exchange.toUpperCase()}: {h.tickerSymbol} · {h.familyMember?.name}
                              </span>
                            </span>
                          </button>
                        </td>
                        <td data-label="Shares" className={cn(tdCls, "text-right tabular-nums")}>{h.totalUnits}</td>
                        <td data-label="Avg cost" className={cn(tdCls, "text-right tabular-nums")}>{formatPrice(h.avgBuyPrice)}</td>
                        <td data-label="Price" className={cn(tdCls, "text-right tabular-nums")} title={`Updated ${formatDate(h.priceUpdatedAt)}`}>{formatPrice(h.currentPrice)}</td>
                        <td data-label="Value" className={cn(tdCls, "text-right font-semibold tabular-nums")}>{formatINR(h.currentValue)}</td>
                        <td data-label="Gain" className={cn(tdCls, "text-right tabular-nums")}>
                          <span className={plCls(h.unrealizedPL)}>
                            {signed(h.unrealizedPL)}
                            <span className="block text-xs">{h.unrealizedPLPercent}%</span>
                          </span>
                        </td>
                        <td className={tdCls}>
                          <RowActions
                            name={h.companyName}
                            onEdit={() => openHolding(h)}
                            onDelete={() => remove(`/stocks/${h.id}`, `Delete ${h.companyName} and its history?`)}
                          />
                        </td>
                      </tr>
                      {isOpen && (
                        <tr className="bg-slate-50 dark:bg-slate-900/40">
                          <td colSpan={7} className="px-4 py-4">
                            <div className="mb-2 flex items-center justify-between">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Transactions</h3>
                              <button type="button" onClick={() => openTx(h)} className="text-sm font-medium text-blue-600 hover:underline dark:text-ocean-accent">
                                Add transaction
                              </button>
                            </div>
                            {h.transactions.length === 0 ? (
                              <p className="text-sm text-slate-500 dark:text-slate-400">Nothing recorded yet.</p>
                            ) : (
                              <ul className="divide-y divide-slate-200 dark:divide-slate-700">
                                {h.transactions.map((tx) => (
                                  <li key={tx.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm text-slate-700 dark:text-slate-300">
                                    <span className="w-28">{formatDate(tx.date)}</span>
                                    <span className="w-28 font-medium">{TX_LABELS[tx.type]}</span>
                                    <span className="flex-1">
                                      {tx.type === "split"
                                        ? `1 share became ${tx.quantity}`
                                        : tx.type === "bonus"
                                          ? `${tx.quantity} shares`
                                          : `${tx.quantity} × ${formatPrice(tx.price)}`}
                                    </span>
                                    <RowActions
                                      name={`${TX_LABELS[tx.type]} on ${formatDate(tx.date)}`}
                                      onDelete={() => remove(`/stocks/${h.id}/transactions/${tx.id}`, "Delete this transaction?")}
                                    />
                                  </li>
                                ))}
                              </ul>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal open={holdingOpen} onClose={() => setHoldingOpen(false)} title={editing ? "Edit stock" : "Add stock"} className="sm:max-w-lg">
        <form onSubmit={saveHolding} className={formGridCls}>
          <Field label="Company" className="sm:col-span-2">
            <input className={inputCls} required maxLength={200} value={holdingForm.companyName} onChange={(e) => setHolding({ companyName: e.target.value })} placeholder="Tata Consultancy Services" />
          </Field>
          <Field label="Symbol">
            <input className={inputCls} required maxLength={20} disabled={!!editing} value={holdingForm.tickerSymbol} onChange={(e) => setHolding({ tickerSymbol: e.target.value.toUpperCase() })} placeholder="TCS" />
          </Field>
          <Field label="Exchange">
            <select className={inputCls} disabled={!!editing} value={holdingForm.exchange} onChange={(e) => setHolding({ exchange: e.target.value as Exchange })}>
              <option value="nse">NSE</option>
              <option value="bse">BSE</option>
            </select>
          </Field>
          <Field label="Owner">
            <select className={inputCls} required disabled={!!editing} value={holdingForm.familyMemberId} onChange={(e) => setHolding({ familyMemberId: e.target.value })}>
              {members?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
          <Field label="Current price (₹)">
            <input className={inputCls} type="number" min="0" step="0.01" required value={holdingForm.currentPrice} onChange={(e) => setHolding({ currentPrice: e.target.value })} />
          </Field>
          <Field label="Broker" className="sm:col-span-2">
            <input className={inputCls} maxLength={100} value={holdingForm.brokerName} onChange={(e) => setHolding({ brokerName: e.target.value })} />
          </Field>
          <FormActions saving={saving} onCancel={() => setHoldingOpen(false)} />
        </form>
      </Modal>

      <Modal open={!!txFor} onClose={() => setTxFor(null)} title={`Add transaction: ${txFor?.companyName ?? ""}`} className="sm:max-w-lg">
        <form onSubmit={saveTx} className={formGridCls}>
          <Field label="Type">
            <select className={inputCls} value={txForm.type} onChange={(e) => setTx({ type: e.target.value as StockTransactionType })}>
              {Object.entries(TX_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Date">
            <input className={inputCls} type="date" required value={txForm.date} onChange={(e) => setTx({ date: e.target.value })} />
          </Field>
          <Field label={QUANTITY_LABELS[txForm.type]} hint={txForm.type === "split" ? "For a 1:5 split, enter 5" : undefined}>
            <input className={inputCls} type="number" min="0.001" step="any" required value={txForm.quantity} onChange={(e) => setTx({ quantity: e.target.value })} />
          </Field>
          {txForm.type !== "bonus" && txForm.type !== "split" && (
            <Field label={txForm.type === "dividend" ? "Dividend per share (₹)" : "Price per share (₹)"}>
              <input className={inputCls} type="number" min="0" step="0.01" required value={txForm.price} onChange={(e) => setTx({ price: e.target.value })} />
            </Field>
          )}
          {(txForm.type === "buy" || txForm.type === "sell") && (
            <Field label="Brokerage and charges (₹)">
              <input className={inputCls} type="number" min="0" step="0.01" value={txForm.brokerage} onChange={(e) => setTx({ brokerage: e.target.value })} />
            </Field>
          )}
          <FormActions saving={saving} onCancel={() => setTxFor(null)} />
        </form>
      </Modal>
    </div>
  );
}
