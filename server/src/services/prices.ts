import type { PriceUpdateResponse, SchemeOption } from "@diary/shared";
import { parseStatementDate } from "@diary/shared";
import { prisma } from "../models/prisma.js";
import { daysBetween, startOfDay, todayInIndia } from "../utils/dates.js";

// Both publish once a day, after markets close
const AMFI_URL = "https://portal.amfiindia.com/spages/NAVAll.txt";
const NSE_URL = "https://nsearchives.nseindia.com/products/content/sec_bhavdata_full_";

const CACHE_MS = 6 * 60 * 60 * 1000;
const TIMEOUT_MS = 20_000;
/** Longest market holiday to look back over */
const MAX_DAYS_BACK = 6;
/** Units are bought at the NAV of the next working day or so */
const UNITS_WINDOW_DAYS = 4;

export interface StockPrices {
  date: Date;
  close: Map<string, number>; // symbol → rupees
}

async function download(url: string): Promise<string | null> {
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible)", Accept: "text/csv,text/plain,*/*" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.text();
}

/**
 * AMFI's semicolon-separated file, with fund house headings in between. Columns are
 * found by name: Plan and Option were once part of the scheme name, and could move again.
 */
export function parseNavFile(text: string): Map<string, SchemeOption> {
  const rows = text.split(/\r?\n/).map((line) => line.split(";").map((cell) => cell.trim()));
  const header = rows.find((cells) => cells[0] === "Scheme Code") ?? [];
  const column = (name: string) => header.indexOf(name);
  const nameColumns = ["Scheme Name", "Plan", "Option"].map(column).filter((i) => i !== -1);
  const navColumn = column("Net Asset Value");
  const dateColumn = column("Date");
  if (nameColumns.length === 0 || navColumn === -1 || dateColumn === -1) {
    throw new Error("AMFI changed its file format");
  }

  const schemes = new Map<string, SchemeOption>();
  for (const cells of rows) {
    const code = cells[0];
    if (cells.length !== header.length || !/^\d+$/.test(code)) continue;
    const nav = Number(cells[navColumn]);
    const date = parseStatementDate(cells[dateColumn]);
    if (!(nav > 0) || !date) continue; // "N.A." for schemes that have closed
    const name = nameColumns.map((i) => cells[i]).filter((part) => part && part !== "-").join(" - ");
    schemes.set(code, { code, name, nav, date });
  }
  return schemes;
}

/** NSE's daily file. Column positions are read from the header. */
export function parseStockFile(text: string): Map<string, number> {
  const [header, ...lines] = text.split(/\r?\n/).map((l) => l.split(",").map((c) => c.trim()));
  const symbol = header.indexOf("SYMBOL");
  const series = header.indexOf("SERIES");
  const close = header.indexOf("CLOSE_PRICE");
  if (symbol === -1 || series === -1 || close === -1) throw new Error("NSE changed its file format");
  const prices = new Map<string, number>();
  for (const cells of lines) {
    const price = Number(cells[close]);
    // Ordinary shares only; the same symbol can also have bonds
    if (/^(EQ|BE|BZ|SM|ST)$/.test(cells[series] ?? "") && price > 0) prices.set(cells[symbol], price);
  }
  return prices;
}

/** Shares one download between callers, and doesn't remember failures. */
function cached<T>(load: () => Promise<T>) {
  let entry: { at: number; value: Promise<T> } | null = null;
  return () => {
    if (!entry || Date.now() - entry.at > CACHE_MS) {
      const value = load();
      entry = { at: Date.now(), value };
      value.catch(() => {
        entry = null;
      });
    }
    return entry.value;
  };
}

const getNavs = cached(async () => {
  const navs = parseNavFile((await download(AMFI_URL)) ?? "");
  if (navs.size === 0) throw new Error("AMFI's file was empty");
  return navs;
});

const getStockPrices = cached(async (): Promise<StockPrices> => {
  const day = todayInIndia();
  for (let back = 0; back <= MAX_DAYS_BACK; back++) {
    const date = new Date(day.getTime() - back * 24 * 60 * 60 * 1000);
    if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
    const [y, m, d] = date.toISOString().slice(0, 10).split("-");
    const text = await download(`${NSE_URL}${d}${m}${y}.csv`);
    if (text) return { date, close: parseStockFile(text) };
  }
  throw new Error("NSE has published no recent prices");
});

/** Finds schemes containing every word typed. */
export async function searchSchemes(query: string): Promise<SchemeOption[]> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches: SchemeOption[] = [];
  for (const scheme of (await getNavs()).values()) {
    const name = scheme.name.toLowerCase();
    if (words.every((w) => name.includes(w))) matches.push(scheme);
  }
  return matches.sort((a, b) => a.name.length - b.name.length).slice(0, 25);
}

/** Applies published prices to one user's holdings. */
export async function applyPrices(
  userId: string,
  navs: Map<string, SchemeOption> | null,
  stocks: StockPrices | null,
): Promise<Pick<PriceUpdateResponse, "funds" | "stocks" | "missing">> {
  const [funds, holdings] = await Promise.all([
    prisma.mutualFund.findMany({
      where: { userId, isActive: true },
      include: { transactions: { where: { units: null, type: { in: ["sip", "lumpsum"] } } } },
    }),
    prisma.stockHolding.findMany({ where: { userId, isActive: true } }),
  ]);
  const result = { funds: 0, stocks: 0, missing: [] as string[] };

  for (const fund of navs ? funds : []) {
    const scheme = fund.schemeCode && navs!.get(fund.schemeCode);
    if (!scheme) {
      result.missing.push(`${fund.fundName}: ${fund.schemeCode ? "no longer published" : "not linked to a scheme"}`);
      continue;
    }
    const navDate = new Date(scheme.date);
    await prisma.mutualFund.update({ where: { id: fund.id }, data: { currentNav: scheme.nav, navDate } });
    for (const tx of fund.transactions) {
      const age = daysBetween(tx.date, navDate);
      if (age < 0 || age > UNITS_WINDOW_DAYS) continue;
      const units = Math.round((Number(tx.amount) / 100 / scheme.nav) * 1000) / 1000;
      await prisma.mFTransaction.update({ where: { id: tx.id }, data: { units, nav: scheme.nav } });
    }
    result.funds++;
  }

  for (const holding of stocks ? holdings : []) {
    const price = stocks!.close.get(holding.tickerSymbol);
    if (!price) {
      result.missing.push(`${holding.companyName}: ${holding.tickerSymbol} is not in NSE's list`);
      continue;
    }
    // Keep a price typed in after that day's close
    if (startOfDay(holding.priceUpdatedAt) <= stocks!.date || holding.currentPrice === 0n) {
      await prisma.stockHolding.update({
        where: { id: holding.id },
        data: { currentPrice: BigInt(Math.round(price * 100)), priceUpdatedAt: stocks!.date },
      });
    }
    result.stocks++;
  }
  return result;
}

/** Downloads the latest prices, if needed, and applies them. One source failing doesn't stop the other. */
export async function updatePrices(userId: string): Promise<PriceUpdateResponse> {
  const [hasFunds, hasStocks] = await Promise.all([
    prisma.mutualFund.count({ where: { userId, isActive: true, schemeCode: { not: null } } }),
    prisma.stockHolding.count({ where: { userId, isActive: true } }),
  ]);
  const [navs, stocks] = await Promise.allSettled([
    hasFunds ? getNavs() : Promise.resolve(null),
    hasStocks ? getStockPrices() : Promise.resolve(null),
  ]);
  const failed: PriceUpdateResponse["failed"] = [];
  for (const [name, outcome] of [["funds", navs], ["stocks", stocks]] as const) {
    if (outcome.status === "rejected") {
      failed.push(name);
      console.error(`[Prices] Could not load ${name}:`, outcome.reason);
    }
  }
  const applied = await applyPrices(
    userId,
    navs.status === "fulfilled" ? navs.value : null,
    stocks.status === "fulfilled" ? stocks.value : null,
  );
  return { ...applied, failed };
}
