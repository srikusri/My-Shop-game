/** Round to 2 decimals, avoiding floating point drift (0.1 + 0.2 => 0.3). */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** True for a finite number greater than zero. */
export function isPositiveAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Parse user input into a whole number >= min (defaults to min on bad input). */
export function toWholeNumber(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(Math.max(n, min), max);
}
