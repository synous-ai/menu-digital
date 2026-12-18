/**
 * The single pricing function of Eleva. The browser uses it to show the
 * estimate and the server runs it again on the current catalog before
 * producing the inquiry. Totals sent by a browser are never trusted.
 */
import type { CatalogProduct, CatalogSnapshot } from "./catalog";
import { discountCents } from "./money";

export const MAX_QUANTITY = 99;
export const MAX_LINES = 50;

export type CartLineInput = { productId: string; quantity: number; choiceIds: string[] };
export type PaymentChoice = "coordinate" | "cash";

export type ChosenChoice = { groupId: string; groupName: string; choiceId: string; name: string; extraCents: number };

export type QuoteLine = {
  key: string;
  product: CatalogProduct;
  quantity: number;
  chosen: ChosenChoice[];
  /** Price of one unit with its options; null while the price is pending. */
  unitCents: number | null;
  lineCents: number | null;
};

export type QuoteIssue = { key: string; productId: string; message: string };

export type Quote = {
  lines: QuoteLine[];
  issues: QuoteIssue[];
  units: number;
  knownSubtotalCents: number;
  discountCents: number;
  totalCents: number;
  pendingUnits: number;
  /** total: every price known · partial: some pending · none: every line pending (no amount shown). */
  amountKind: "total" | "partial" | "none" | "empty";
};

export type SelectionResult = { ok: true; chosen: ChosenChoice[] } | { ok: false; message: string };

/** Checks the buyer's choices against the product's option groups (min, max, existence, availability). */
export function checkChoices(product: CatalogProduct, choiceIds: string[]): SelectionResult {
  if (!Array.isArray(choiceIds) || choiceIds.some((id) => typeof id !== "string")) {
    return { ok: false, message: "No pudimos leer las opciones elegidas." };
  }
  const wanted = new Set(choiceIds);
  if (wanted.size !== choiceIds.length) return { ok: false, message: "Hay una opción repetida." };
  const chosen: ChosenChoice[] = [];
  const known = new Set<string>();
  for (const group of product.options) {
    let count = 0;
    for (const choice of group.choices) {
      const id = `${group.id}.${choice.id}`;
      known.add(id);
      if (!wanted.has(id)) continue;
      if (!choice.available) return { ok: false, message: `«${choice.name}» no está disponible por ahora.` };
      count += 1;
      chosen.push({ groupId: group.id, groupName: group.name, choiceId: choice.id, name: choice.name, extraCents: choice.extraCents });
    }
    if (count < group.min) {
      return { ok: false, message: group.min === 1 ? `Elegí una opción de «${group.name}».` : `Elegí al menos ${group.min} opciones de «${group.name}».` };
    }
    if (count > group.max) {
      return { ok: false, message: group.max === 1 ? `En «${group.name}» podés elegir una sola opción.` : `En «${group.name}» podés elegir hasta ${group.max} opciones.` };
    }
  }
  for (const id of wanted) if (!known.has(id)) return { ok: false, message: "Una opción elegida ya no existe. Revisá el producto." };
  return { ok: true, chosen };
}

/**
 * Row identity: business, presentation and the chosen option ids ordered by
 * group and choice position. Two different fillings make two rows.
 */
export function lineKey(businessId: string, product: CatalogProduct, choiceIds: string[]): string {
  const wanted = new Set(choiceIds);
  const ordered: string[] = [];
  for (const group of product.options) {
    for (const choice of group.choices) {
      const id = `${group.id}.${choice.id}`;
      if (wanted.has(id)) ordered.push(id);
    }
  }
  return [businessId, product.id, ordered.join(",")].join("|");
}

export function computeQuote(catalog: CatalogSnapshot, input: CartLineInput[], payment: PaymentChoice): Quote {
  const products = new Map(catalog.products.map((product) => [product.id, product]));
  const issues: QuoteIssue[] = [];
  const merged = new Map<string, QuoteLine>();
  const rows = Array.isArray(input) ? input.slice(0, MAX_LINES + 1) : [];
  if (rows.length > MAX_LINES) issues.push({ key: "", productId: "", message: `Podés consultar hasta ${MAX_LINES} productos distintos.` });

  for (const row of rows.slice(0, MAX_LINES)) {
    const product = typeof row?.productId === "string" ? products.get(row.productId) : undefined;
    const choiceIds = Array.isArray(row?.choiceIds) ? row.choiceIds : [];
    if (!product) {
      issues.push({ key: String(row?.productId ?? ""), productId: String(row?.productId ?? ""), message: "Este producto ya no está en la carta." });
      continue;
    }
    const key = lineKey(catalog.businessId, product, choiceIds);
    if (!Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > MAX_QUANTITY) {
      issues.push({ key, productId: product.id, message: `La cantidad debe ser un número entero entre 1 y ${MAX_QUANTITY}.` });
      continue;
    }
    if (product.paused) {
      issues.push({ key, productId: product.id, message: `«${product.title}» está pausado por ahora.` });
      continue;
    }
    const selection = checkChoices(product, choiceIds);
    if (!selection.ok) {
      issues.push({ key, productId: product.id, message: selection.message });
      continue;
    }
    const previous = merged.get(key);
    if (previous) {
      const quantity = previous.quantity + row.quantity;
      if (quantity > MAX_QUANTITY) {
        issues.push({ key, productId: product.id, message: `Máximo ${MAX_QUANTITY} unidades de «${product.title}» con esas opciones.` });
        continue;
      }
      previous.quantity = quantity;
      previous.lineCents = previous.unitCents === null ? null : previous.unitCents * quantity;
      continue;
    }
    const extras = selection.chosen.reduce((sum, choice) => sum + choice.extraCents, 0);
    const unitCents = product.priceMode === "fixed" && product.priceCents !== null ? product.priceCents + extras : null;
    merged.set(key, {
      key,
      product,
      quantity: row.quantity,
      chosen: selection.chosen,
      unitCents,
      lineCents: unitCents === null ? null : unitCents * row.quantity,
    });
  }

  const lines = [...merged.values()];
  let knownSubtotalCents = 0;
  let eligibleCents = 0;
  let pendingUnits = 0;
  let units = 0;
  // A live menu only honours a discount the business approved, whatever the snapshot carries.
  const rule = catalog.discount && (catalog.status !== "live" || catalog.discount.mode === "approved") ? catalog.discount : null;
  const excluded = new Set(rule?.excludedProductIds ?? []);
  for (const line of lines) {
    units += line.quantity;
    if (line.lineCents === null) pendingUnits += line.quantity;
    else {
      knownSubtotalCents += line.lineCents;
      if (!excluded.has(line.product.id)) eligibleCents += line.lineCents;
    }
  }
  const discount = payment === "cash" && rule ? discountCents(eligibleCents, rule.bps) : 0;
  const amountKind: Quote["amountKind"] =
    lines.length === 0 ? "empty" : pendingUnits === 0 ? "total" : pendingUnits === units ? "none" : "partial";
  return {
    lines,
    issues,
    units,
    knownSubtotalCents,
    discountCents: discount,
    totalCents: knownSubtotalCents - discount,
    pendingUnits,
    amountKind,
  };
}
