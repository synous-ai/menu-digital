/**
 * Money is always an integer number of cents. ARS 57.000 = 5_700_000.
 * Formatting happens only at the presentation edge.
 */
export const MAX_PRICE_CENTS = 2_000_000_000;

export function isValidPriceCents(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0 && (value as number) <= MAX_PRICE_CENTS;
}

const formatters = new Map<string, Intl.NumberFormat>();
function formatter(locale: string, fractionDigits: number) {
  const key = `${locale}:${fractionDigits}`;
  let found = formatters.get(key);
  if (!found) {
    found = new Intl.NumberFormat(locale, { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits });
    formatters.set(key, found);
  }
  return found;
}

/** 5700000 → "$57.000" (es-AR). Cents are shown only when the amount has them. */
export function formatCents(cents: number, locale = "es-AR"): string {
  const sign = cents < 0 ? "−" : "";
  const abs = Math.abs(cents);
  const digits = abs % 100 === 0 ? 0 : 2;
  return `${sign}$${formatter(locale, digits).format(abs / 100)}`;
}

/** Owner-typed pesos ("57000", "57.000", "57.000,50") → cents, or null when unreadable. */
export function parsePesosToCents(text: string): number | null {
  const raw = String(text ?? "").trim().replace(/^\$\s*/, "");
  if (!raw) return null;
  const match = /^((?:\d{1,3}(?:\.\d{3})+)|\d+)(?:,(\d{1,2}))?$/.exec(raw);
  if (!match) return null;
  const cents = Number(match[1].replace(/\./g, "")) * 100 + Number((match[2] ?? "0").padEnd(2, "0"));
  return isValidPriceCents(cents) ? cents : null;
}

/** Basis-point discount rounded once over the eligible sum: 5_700_000 × 1000 bps → 570_000. */
export function discountCents(eligibleCents: number, bps: number): number {
  if (!Number.isSafeInteger(eligibleCents) || eligibleCents <= 0) return 0;
  if (!Number.isInteger(bps) || bps <= 0 || bps > 10_000) return 0;
  return Math.round((eligibleCents * bps) / 10_000);
}
