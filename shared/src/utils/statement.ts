import type { ExpenseCategory, IncomeSource } from "../types/finance";

/** One transaction read from a bank statement. */
export interface StatementRow {
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // rupees, always positive
  direction: "debit" | "credit";
  category: ExpenseCategory; // suggestion for debits
  source: IncomeSource; // suggestion for credits
  /** Looks like money moved between your own accounts, not spent or earned. */
  likelyTransfer: boolean;
}

export interface ParsedStatement {
  rows: StatementRow[];
  /** Lines below the header that had a date but no usable amount. */
  skipped: number;
}

const MAX_DESCRIPTION = 200;

/** Splits delimited text into cells, honouring quotes. */
function splitCells(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((c) => c.replace(/\s+/g, " ").trim()));
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Reads the day-first dates Indian banks use, plus ISO dates. Returns YYYY-MM-DD or null. */
export function parseStatementDate(value: string): string | null {
  const text = value.trim();
  let day: number;
  let month: number;
  let year: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/.exec(text);
  const local = /^(\d{1,2})[-/. ]([a-z]{3,9}|\d{1,2})[-/., ]+(\d{4}|\d{2})(?: .*)?$/i.exec(text);
  if (iso) {
    [year, month, day] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (local) {
    day = Number(local[1]);
    month = /^\d/.test(local[2])
      ? Number(local[2])
      : MONTHS.indexOf(local[2].slice(0, 3).toLowerCase()) + 1;
    year = Number(local[3]);
    if (year < 100) year += 2000;
  } else return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  const isReal =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return isReal ? date.toISOString().slice(0, 10) : null;
}

/** Reads "1,23,456.78", "₹500", "(500)" or "500.00 Dr". Returns a signed number or null. */
function parseAmount(value: string | undefined): { amount: number; marker: "dr" | "cr" | null } | null {
  if (!value) return null;
  const marker = /\bdr\b|\d\s*dr\.?$/i.test(value) ? "dr" : /\bcr\b|\d\s*cr\.?$/i.test(value) ? "cr" : null;
  const negative = /^\(.*\)$/.test(value) || /^[^\d]*-/.test(value) || /\d-$/.test(value);
  const digits = value.replace(/₹|inr|rs\.?|dr\.?|cr\.?|[,()\s+-]/gi, "");
  if (!/^\d*\.?\d+$/.test(digits)) return null;
  const amount = Number(digits);
  return { amount: negative ? -amount : amount, marker };
}

interface Columns {
  date: number;
  description: number;
  debit: number;
  credit: number;
  amount: number;
  type: number;
}

function findColumns(cells: string[]): Columns | null {
  const headers = cells.map((c) => c.toLowerCase());
  const find = (pattern: RegExp, exclude?: RegExp) =>
    headers.findIndex((h) => pattern.test(h) && !exclude?.test(h));
  const cols: Columns = {
    date: find(/date/, /value/),
    description: find(/narration|description|particular|remark|details/),
    debit: find(/withdraw|debit|paid out|^dr\b/, /credit|dr ?\/ ?cr|card/),
    credit: find(/deposit|credit|paid in|^cr\b/, /debit|dr ?\/ ?cr|card/),
    amount: find(/amount/, /withdraw|deposit|balance|debit|credit/),
    type: find(/dr ?\/ ?cr|cr ?\/ ?dr|debit ?\/ ?credit|^type$|transaction type/),
  };
  if (cols.date === -1) cols.date = find(/date/);
  if (cols.amount === -1) cols.amount = find(/^amount/);
  const hasSplit = cols.debit !== -1 && cols.credit !== -1;
  if (cols.date === -1 || cols.description === -1 || (!hasSplit && cols.amount === -1)) return null;
  return cols;
}

// Merchant and bank names
// cspell:disable
const CATEGORY_KEYWORDS: [ExpenseCategory, RegExp][] = [
  ["eating_out", /swiggy(?! ?instamart)|zomato|domino|pizza|mcdonald|\bkfc\b|starbucks|restaurant|\bcafe\b|eatery|biryani/],
  ["groceries", /bigbasket|blinkit|zepto|instamart|\bdmart\b|avenue supermart|jiomart|grocer|kirana|supermarket|provision/],
  ["vegetables_fruits", /vegetable|\bfruits?\b|hopcoms/],
  ["fuel", /petrol|diesel|\bfuel\b|\bhpcl\b|\bbpcl\b|\biocl\b|indian ?oil|bharat petro|hindustan petro|filling station/],
  ["transport", /\buber\b|\bola\b|rapido|\bmetro\b|irctc|redbus|fastag|\btoll\b|\bbmtc\b|\bksrtc\b/],
  ["school_fees", /school|tuition|college|university|\bbyjus?\b/],
  ["medical", /pharmac|apollo|medplus|hospital|clinic|medical|1mg|pharmeasy|diagnostic/],
  ["internet_mobile", /airtel|\bjio\b|vodafone|\bbsnl\b|broadband|recharge|act fibernet/],
  ["utilities", /electric|\bbescom\b|\bmseb\b|tneb|water bill|\bbwssb\b|indane|\blpg\b|\bgas\b/],
  ["religious", /temple|donation|\btrust\b|devasthanam|church|mosque|gurudwara/],
  ["clothing", /myntra|\bajio\b|\bzara\b|\bh&m\b|westside|pantaloons|garment|textile/],
  ["rent", /\brent\b/],
  ["household", /urban ?company|\bikea\b|hardware|plumb|electrician|\bmaid\b/],
];

const SOURCE_KEYWORDS: [IncomeSource, RegExp][] = [
  ["salary", /salary|\bsal\b|payroll/],
  ["pension", /pension/],
  ["rental", /\brent\b/],
];

const TRANSFER_PATTERN =
  /credit ?card (?:payment|bill)|card payment|\bcred\b|billdesk.*card|self ?(?:transfer|trf)|own a\/?c|\bto self\b|fixed deposit|\bfd (?:booking|creation)\b|\bfd through\b|\bemi\b|mutual fund|zerodha|groww|\bsip\b|\breversal\b|\brefund\b/;
// cspell:enable

/** Suggests a category from merchant names. */
export function classify(description: string) {
  const text = description.toLowerCase().replace(/[_*]/g, " ");
  return {
    category: CATEGORY_KEYWORDS.find(([, p]) => p.test(text))?.[0] ?? ("other" as const),
    source: SOURCE_KEYWORDS.find(([, p]) => p.test(text))?.[0] ?? ("other" as const),
    likelyTransfer: TRANSFER_PATTERN.test(text),
  };
}

/**
 * Reads a CSV or tab-separated statement from most Indian banks. Banks put account
 * details above the table, so the header row is found by its column names.
 * Throws when no transaction table is found.
 */
export function parseStatement(text: string): ParsedStatement {
  const clean = text.replace(/^\uFEFF/, "");
  for (const delimiter of [",", "\t", ";", "|"]) {
    const table = splitCells(clean, delimiter);
    const headerIndex = table.findIndex((cells) => findColumns(cells) !== null);
    if (headerIndex === -1) continue;
    const cols = findColumns(table[headerIndex])!;
    const rows: StatementRow[] = [];
    let skipped = 0;

    for (const cells of table.slice(headerIndex + 1)) {
      const date = parseStatementDate(cells[cols.date] ?? "");
      if (!date) continue; // page breaks, totals and footers
      let signed = 0; // negative = money out
      if (cols.debit !== -1 && cols.credit !== -1) {
        const debit = parseAmount(cells[cols.debit])?.amount ?? 0;
        const credit = parseAmount(cells[cols.credit])?.amount ?? 0;
        signed = Math.abs(credit) - Math.abs(debit);
      } else {
        const parsed = parseAmount(cells[cols.amount]);
        const type = cols.type === -1 ? "" : (cells[cols.type] ?? "").toLowerCase();
        if (parsed) {
          const isDebit = /^d/.test(type) || parsed.marker === "dr";
          const isCredit = /^c/.test(type) || parsed.marker === "cr";
          // A bare unsigned amount doesn't say which way the money went, so it is skipped
          if (isDebit) signed = -Math.abs(parsed.amount);
          else if (isCredit) signed = Math.abs(parsed.amount);
          else if (parsed.amount < 0) signed = parsed.amount;
          else if (/^[^\d]*\+/.test(cells[cols.amount])) signed = parsed.amount;
        }
      }
      if (signed === 0) {
        skipped++;
        continue;
      }
      const description = (cells[cols.description] || "Bank transaction").slice(0, MAX_DESCRIPTION);
      rows.push({
        date,
        description,
        amount: Math.round(Math.abs(signed) * 100) / 100,
        direction: signed < 0 ? "debit" : "credit",
        ...classify(description),
      });
    }
    return { rows, skipped };
  }
  throw new Error(
    "No transactions found. The file needs a header row with a date, a description and debit/credit columns.",
  );
}
