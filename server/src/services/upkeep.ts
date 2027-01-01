import { todayInIndia } from "../utils/dates.js";
import { updatePrices } from "./prices.js";
import { createDueEntries } from "./recurring.js";

const doneOn = new Map<string, string>();

/**
 * Once a day per user, on their first request: add repeating entries that have
 * fallen due and refresh market prices. Done here because the free server sleeps and can't keep a timer.
 */
export async function runDailyUpkeep(userId: string): Promise<void> {
  const today = todayInIndia();
  const key = today.toISOString();
  if (doneOn.get(userId) === key) return;
  doneOn.set(userId, key);
  try {
    await createDueEntries(userId, today);
  } catch (error) {
    doneOn.delete(userId); // try again on the next request
    console.error(`[Upkeep] Could not add repeating entries for ${userId}:`, error);
  }
  // Not awaited: downloading prices must not hold up the page
  if (process.env.NODE_ENV !== "test") {
    updatePrices(userId).catch((error) => console.error(`[Upkeep] Could not update prices for ${userId}:`, error));
  }
}
