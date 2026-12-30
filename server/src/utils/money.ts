/** Rupees (API input) → paise (storage). */
export function toPaise(rupees: number): bigint {
  return BigInt(Math.round(rupees * 100));
}
