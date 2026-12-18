/**
 * Pickup date and time requested by the buyer. Everything is compared in the
 * business time zone, never in the device's zone. Opening hours alone do not
 * guarantee a slot: the result is always "subject to confirmation" unless the
 * owner declared complete rules.
 */
import type { CatalogProduct, PickupRules } from "./catalog";

export type PickupRequest = { date: string; time: string };
export type PickupCheck =
  | { ok: true; confirmation: "subject" }
  | { ok: false; field: "date" | "time"; message: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Wall-clock date and time in a time zone: ["2026-12-17", "23:59"]. */
export function localNow(now: Date, timeZone: string): [string, string] {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("sv-SE", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return [`${parts.year}-${parts.month}-${parts.day}`, `${parts.hour}:${parts.minute}`];
}

/** Minutes since epoch of a naive wall-clock moment; both sides use the same zone so offsets cancel. */
const wallMinutes = (date: string, time: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return Date.UTC(y, m - 1, d, hh, mm) / 60000;
};

const isRealDate = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
};

/** The largest preparation time that applies to the cart, or null when nobody declared one. */
export function requiredLeadHours(rules: PickupRules, products: CatalogProduct[]): number | null {
  const values = [rules.leadTimeHours, ...products.map((product) => product.leadTimeHours)].filter(
    (value): value is number => typeof value === "number" && value > 0,
  );
  return values.length ? Math.max(...values) : null;
}

export function checkPickup(
  request: PickupRequest,
  rules: PickupRules,
  timeZone: string,
  now: Date,
  products: CatalogProduct[] = [],
): PickupCheck {
  const { date, time } = request;
  if (!DATE.test(date ?? "") || !isRealDate(date)) return { ok: false, field: "date", message: "Elegí una fecha válida para el retiro." };
  if (!TIME.test(time ?? "")) return { ok: false, field: "time", message: "Elegí una hora válida para el retiro." };

  const [today, current] = localNow(now, timeZone);
  const requested = wallMinutes(date, time);
  const nowMinutes = wallMinutes(today, current);
  if (requested <= nowMinutes) {
    return { ok: false, field: date < today ? "date" : "time", message: "Elegí una fecha y hora futuras para el retiro." };
  }
  if (rules.closedDates.includes(date)) return { ok: false, field: "date", message: "Ese día el local no atiende. Elegí otra fecha." };
  if (rules.days) {
    const weekday = new Date(wallMinutes(date, "00:00") * 60000).getUTCDay();
    if (!rules.days.includes(weekday)) return { ok: false, field: "date", message: "Ese día el local no atiende. Elegí otra fecha." };
  }
  if (rules.openFrom && rules.openTo && (time < rules.openFrom || time > rules.openTo)) {
    return { ok: false, field: "time", message: `Elegí un horario entre las ${rules.openFrom} y las ${rules.openTo} h.` };
  }
  const lead = requiredLeadHours(rules, products);
  if (lead !== null && requested - nowMinutes < lead * 60) {
    return { ok: false, field: "date", message: `Este pedido necesita al menos ${lead} h de anticipación.` };
  }
  return { ok: true, confirmation: "subject" };
}
