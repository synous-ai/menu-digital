/**
 * The single inquiry serializer. It turns a computed quote into the text the
 * buyer may send by WhatsApp. Nothing here records a sale: the shop confirms
 * an order separately.
 */
import type { CatalogSnapshot } from "./catalog";
import { formatCents } from "./money";
import type { PaymentChoice, Quote } from "./quote";

export const NOTE_MAX = 180;
/** wa.me links longer than this are offered as "copy and open the chat without text". */
export const WA_URL_MAX = 2000;

export type InquiryDetails = { date: string; time: string; payment: PaymentChoice; note: string };

export const cleanNote = (note: string) =>
  String(note ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NOTE_MAX);

const units = (count: number) => (count === 1 ? "1 unidad" : `${count} unidades`);

export function buildInquiryMessage(catalog: CatalogSnapshot, quote: Quote, details: InquiryDetails): string {
  const money = (cents: number) => formatCents(cents, catalog.locale);
  const place = catalog.profile.address ? `para retirar en ${catalog.profile.address}` : "para retirar en el local";
  const lines: string[] = [`¡Hola, ${catalog.name}! Quisiera consultar por este pedido ${place}.`, ""];

  for (const line of quote.lines) {
    const label = [line.product.title, line.product.presentation].filter(Boolean).join(" · ");
    const price = line.lineCents === null ? "precio a consultar" : money(line.lineCents);
    lines.push(`${line.quantity} × ${label}${line.product.byRequest ? " (por encargo)" : ""} — ${price}`);
    for (const choice of line.chosen) lines.push(`   ${choice.groupName} · ${choice.name}`);
  }
  lines.push("");

  const [y, m, d] = details.date.split("-");
  lines.push(`Retiro solicitado el ${d}/${m}/${y} a las ${details.time} h.`);
  lines.push(details.payment === "cash" ? "Pago en efectivo." : "Pago a coordinar.");
  if (quote.discountCents > 0 && catalog.discount) {
    lines.push(`Subtotal con precio ${money(quote.knownSubtotalCents)}`);
    lines.push(`Descuento (${catalog.discount.label}) −${money(quote.discountCents)}`);
  }
  if (quote.amountKind === "total") lines.push(`Total estimado ${money(quote.totalCents)}`);
  if (quote.amountKind === "partial") lines.push(`Parcial estimado ${money(quote.totalCents)}`);
  if (quote.pendingUnits > 0) lines.push(`Falta confirmar el importe de ${units(quote.pendingUnits)}.`);
  const note = cleanNote(details.note);
  if (note) lines.push(`Nota · ${note}`);
  lines.push("", "¿Me confirman disponibilidad y total?");
  return lines.join("\n");
}

/** International digits only (8 to 15), as WhatsApp expects. */
export const isWhatsappDigits = (value: string | null | undefined): value is string => /^[1-9]\d{7,14}$/.test(value ?? "");

export type WhatsappTarget = { url: string; withText: boolean };

/** Encodes the text exactly once. Long texts get a chat link without text so the buyer pastes the copy. */
export function whatsappTarget(digits: string, text: string): WhatsappTarget | null {
  if (!isWhatsappDigits(digits)) return null;
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  return url.length <= WA_URL_MAX ? { url, withText: true } : { url: `https://wa.me/${digits}`, withText: false };
}
