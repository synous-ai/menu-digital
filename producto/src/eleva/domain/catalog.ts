/**
 * The catalog contract shared by the public menu, the inquiry builder and the
 * panel preview. The same shape is produced by the fixture adapter (tests) and
 * by the database adapter (published or draft revision). Only approved public
 * fields live here: no costs, leads, notes or owner data.
 */
import type { ThemeConfig } from "./theme";

export type BusinessStatus = "draft" | "demo" | "live" | "suspended" | "archived";
export type PriceMode = "fixed" | "quote";

export type PublicChoice = { id: string; name: string; extraCents: number; available: boolean };
export type PublicOptionGroup = { id: string; name: string; min: number; max: number; choices: PublicChoice[] };

export type CatalogImage = { src: string; focusY: number };

export type CatalogProduct = {
  /** Stable id (database uuid). Never an array position. */
  id: string;
  /** Visual grouping of presentations (two Chocotortas). Null = its own card. */
  groupKey: string | null;
  title: string;
  /** Presentation label such as "16 cm"; null when unknown. */
  presentation: string | null;
  category: string;
  description: string;
  priceMode: PriceMode;
  /** Absolute price of this presentation; null when priceMode is "quote". */
  priceCents: number | null;
  byRequest: boolean;
  paused: boolean;
  /** Optional preparation time in hours; null = unknown (subject to confirmation). */
  leadTimeHours: number | null;
  options: PublicOptionGroup[];
  image: CatalogImage | null;
  note: string | null;
  position: number;
};

export type CatalogCategory = { name: string; icon: string };

export type FeaturedSlide = { productId: string; headline: string; eyebrow: string; icon: string; focusY: number };

export type StoreLine = { icon: string; title: string; note: string };

export type PickupRules = {
  /** "09:00"; null = unknown hours (subject to confirmation). */
  openFrom: string | null;
  openTo: string | null;
  /** Weekdays open, 0 = Sunday. Null = unknown. */
  days: number[] | null;
  /** ISO dates (yyyy-mm-dd) when the shop is closed. */
  closedDates: string[];
  /** Default preparation time in hours; per product values take precedence when larger. */
  leadTimeHours: number | null;
};

export type DiscountRule = {
  bps: number;
  label: string;
  /** "demo" illustrates the promotion in a sample; "approved" was confirmed by the owner. */
  mode: "demo" | "approved";
  /** Product ids excluded from the eligible sum. */
  excludedProductIds: string[];
};

export type BusinessProfile = {
  tagline: string;
  address: string;
  city: string;
  hoursText: string;
  instagram: string | null;
  mapsUrl: string | null;
  benefitText: string | null;
  footerNote: string;
  storeLines: StoreLine[];
};

export type CatalogSnapshot = {
  businessId: string;
  slug: string;
  name: string;
  status: BusinessStatus;
  /** Changes whenever the content changes; carts and favorites are keyed by it. */
  version: string;
  locale: string;
  currency: string;
  timezone: string;
  logo: CatalogImage | null;
  theme: ThemeConfig;
  profile: BusinessProfile;
  pickup: PickupRules;
  discount: DiscountRule | null;
  categories: CatalogCategory[];
  featured: FeaturedSlide[];
  products: CatalogProduct[];
};

/** Mode of the buyer-facing menu. Only "live" may open a real WhatsApp chat. */
export type MenuMode = "demo" | "live" | "preview";

/* ---------- Card grouping ---------- */

export type CatalogCard = {
  /** Product shown on the card (first presentation by position). */
  lead: CatalogProduct;
  members: CatalogProduct[];
};

export function buildCards(products: CatalogProduct[]): CatalogCard[] {
  const sorted = [...products].sort((a, b) => a.position - b.position);
  const cards: CatalogCard[] = [];
  const byGroup = new Map<string, CatalogCard>();
  for (const product of sorted) {
    if (!product.groupKey) {
      cards.push({ lead: product, members: [product] });
      continue;
    }
    const card = byGroup.get(product.groupKey);
    if (card) card.members.push(product);
    else {
      const created = { lead: product, members: [product] };
      byGroup.set(product.groupKey, created);
      cards.push(created);
    }
  }
  return cards;
}

export const activeMembers = (card: CatalogCard) => card.members.filter((member) => !member.paused);

/**
 * "Desde" price of a card: the lowest known, active price. Quote-only or
 * paused presentations never contribute, so the menu never shows "Desde $0".
 */
export function cardFromCents(card: CatalogCard): number | null {
  const known = activeMembers(card)
    .map((member) => member.priceCents)
    .filter((value): value is number => value !== null && value > 0);
  return known.length ? Math.min(...known) : null;
}

export type CardPriceLabel =
  | { kind: "paused" }
  | { kind: "quote" }
  | { kind: "price"; cents: number; from: boolean };

export function cardPrice(card: CatalogCard): CardPriceLabel {
  const active = activeMembers(card);
  if (active.length === 0) return { kind: "paused" };
  const from = cardFromCents(card);
  if (from === null) return { kind: "quote" };
  const distinct = new Set(active.map((member) => member.priceCents));
  return { kind: "price", cents: from, from: card.members.length > 1 && distinct.size > 1 };
}

/* ---------- Search ---------- */

export const foldText = (text: string) =>
  String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function cardMatches(card: CatalogCard, query: string): boolean {
  const needle = foldText(query.trim());
  if (!needle) return true;
  return card.members.some((member) =>
    foldText(
      [
        member.title,
        member.category,
        member.description,
        member.presentation ?? "",
        member.byRequest ? "por encargo" : "",
        ...member.options.flatMap((group) => [group.name, ...group.choices.map((choice) => choice.name)]),
      ].join(" "),
    ).includes(needle),
  );
}
