import type { ExpenseCategory } from "../types/finance";
import { classify, parseStatementDate } from "./statement";

/** What could be read from a message or receipt. Always shown for checking before saving. */
export interface DetectedExpense {
  amount: number; // rupees
  date: string | null; // YYYY-MM-DD
  description: string;
  category: ExpenseCategory;
}

export type MessageResult =
  | ({ kind: "expense" } & DetectedExpense)
  | { kind: "credit"; amount: number }
  | { kind: "none" };

// cspell:disable
const AMOUNT = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/gi;
const NOT_SPENDING = /(?:bal(?:ance)?|limit|lmt|avl|available|outstanding|total due|min(?:imum)? due)[^\d₹]{0,25}$/i;
const DATE = /\b(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[-/. ]?(?:[a-z]{3}|\d{1,2})[-/. ]?\d{2,4})\b/gi;

const toNumber = (text: string) => Number(text.replace(/,/g, ""));

function findDate(text: string): string | null {
  for (const [, candidate] of text.matchAll(DATE)) {
    // "02Jan27" has no separators
    const spaced = candidate.replace(/^(\d{1,2})([a-z]{3})(\d{2,4})$/i, "$1-$2-$3");
    const date = parseStatementDate(spaced);
    if (date) return date;
  }
  return null;
}

/** "swiggy.stores@icici" → "swiggy stores" */
function tidyName(name: string): string {
  return name
    .replace(/@\w+/, "")
    .replace(/[_.*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

const MERCHANT_PATTERNS = [
  /\b(?:to|towards)\s+(?:vpa\s+)?([\w.-]+@\w+)/i,
  /\bat\s+([A-Z0-9][\w&.*' -]{1,40}?)(?=\s+(?:on|dt|via|using|ref|avl|bal|for)\b|[.;,(]|\s*$)/i,
  /\b(?:to|towards|info:?)\s+([A-Z][\w&.*' -]{1,40}?)(?=\s+(?:on|dt|via|using|ref|upi|avl|bal|for|credited)\b|[.;,(]|\s*$)/i,
  /[;,.]\s*([A-Z][\w&.*' -]{1,40}?)\s+credited\b/,
];

/** Reads a bank, card or UPI message. */
export function parseTransactionMessage(text: string): MessageResult {
  const message = text.replace(/\s+/g, " ").trim();
  if (/\botp\b|one[- ]time password|will be debited|is due|requested money/i.test(message)) return { kind: "none" };

  const amounts = [...message.matchAll(AMOUNT)].filter((m) => !NOT_SPENDING.test(message.slice(0, m.index)));
  const amount = amounts.length > 0 ? toNumber(amounts[0][1]) : 0;
  if (!(amount > 0)) return { kind: "none" };

  // "debited from your account and credited to SWIGGY" is spending: what comes first decides
  const debit = message.search(/debited|spent|sent|paid|withdrawn|purchase|txn of|transaction of/i);
  const credit = message.search(/credited|received|deposited|refund/i);
  if (debit === -1 && credit === -1) return { kind: "none" };
  if (debit === -1 || (credit !== -1 && credit < debit)) return { kind: "credit", amount };

  const merchant = MERCHANT_PATTERNS.map((p) => p.exec(message)?.[1]).find((m) => m && !/^(?:a\/?c|your|hdfc bank a)/i.test(m));
  const description = merchant ? tidyName(merchant) : /withdrawn|atm/i.test(message) ? "Cash withdrawal" : "";
  return {
    kind: "expense",
    amount,
    date: findDate(message),
    description,
    category: classify(description || message).category,
  };
}

const TOTAL_LABELS = [
  /grand\s*total|amount\s*(?:payable|paid|due)|net\s*(?:amount|payable|total)|bill\s*(?:amount|total)|total\s*(?:amount|payable|due)/i,
  /\btotal\b(?!\s*(?:items?|qty|quantity|savings?|discount|tax|gst))/i,
];

/** Reads the text recognised on a photographed bill. Null when no total was found. */
export function parseReceipt(text: string): DetectedExpense | null {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const lastNumber = (line: string) => {
    const numbers = [...line.matchAll(/\d[\d,]*(?:\.\d{1,2})?/g)].map((m) => toNumber(m[0]));
    return numbers.length > 0 ? numbers[numbers.length - 1] : 0;
  };

  let amount = 0;
  for (const label of TOTAL_LABELS) {
    for (const [i, line] of lines.entries()) {
      if (!label.test(line) || /sub\s*-?\s*total/i.test(line)) continue;
      // The figure can land on the next line when columns are far apart
      const afterLabel = line.slice(line.search(label));
      amount = lastNumber(afterLabel) || (/^[^a-z]*\d[^a-z]*$/i.test(lines[i + 1] ?? "") ? lastNumber(lines[i + 1]) : 0) || amount;
    }
    if (amount > 0) break;
  }
  if (!(amount > 0)) return null;

  const shop = lines.slice(0, 5).find((l) => (l.match(/[a-z]/gi)?.length ?? 0) >= 4 && !/invoice|receipt|gstin|phone|cash memo/i.test(l));
  const description = (shop ?? "").slice(0, 100);
  const named = classify(description).category;
  return {
    amount,
    date: findDate(text),
    description,
    category: named !== "other" ? named : classify(text).category,
  };
}
