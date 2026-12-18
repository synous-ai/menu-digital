/**
 * Read-only adapter: turns a validated import document plus its profile into
 * the same CatalogSnapshot contract the database adapter produces. Used by
 * tests and by the import preview; product ids are the source ids here.
 */
import type { CatalogProduct, CatalogSnapshot } from "../domain/catalog";
import { DEFAULT_THEME } from "../domain/theme";
import type { ImportDocument } from "./contract";
import type { ImportProfile } from "./profile";

export function groupKeyFor(groups: string[][], externalId: string): string | null {
  const group = groups.find((members) => members.includes(externalId));
  return group ? group[0] : null;
}

/** Position of every product: explicit profile order first, then file order. */
export function positionsFor(doc: ImportDocument, profile: ImportProfile): Map<string, number> {
  const positions = new Map<string, number>();
  profile.order.forEach((id) => positions.has(id) || positions.set(id, positions.size));
  doc.items.forEach((item) => positions.has(item.externalId) || positions.set(item.externalId, positions.size));
  return positions;
}

export function snapshotFromImport(
  doc: ImportDocument,
  profile: ImportProfile,
  options: { businessId?: string; imageSrc?: (path: string) => string; status?: CatalogSnapshot["status"] } = {},
): CatalogSnapshot {
  const imageSrc = options.imageSrc ?? ((path: string) => `/${path}`);
  const positions = positionsFor(doc, profile);
  const products: CatalogProduct[] = doc.items.map((item) => ({
    id: item.externalId,
    groupKey: groupKeyFor(doc.groups, item.externalId),
    title: item.title,
    presentation: item.presentation,
    category: item.category,
    description: item.description,
    priceMode: item.priceMode,
    priceCents: item.priceCents,
    byRequest: item.byRequest,
    paused: false,
    leadTimeHours: profile.leadTimes[item.externalId] ?? null,
    options: item.options,
    image: item.imagePath ? { src: imageSrc(item.imagePath), focusY: profile.imageFocus[item.externalId] ?? 58 } : null,
    note: profile.notes[item.externalId] ?? null,
    position: positions.get(item.externalId) ?? 0,
  }));
  return {
    businessId: options.businessId ?? doc.slug,
    slug: doc.slug,
    name: doc.name,
    status: options.status ?? "demo",
    version: "fixture",
    locale: doc.locale,
    currency: doc.currency,
    timezone: doc.timezone,
    logo: doc.logoPath ? { src: imageSrc(doc.logoPath), focusY: 50 } : null,
    theme: doc.theme ?? DEFAULT_THEME,
    profile: profile.profile,
    pickup: profile.pickup,
    discount: profile.discount
      ? { bps: profile.discount.bps, label: profile.discount.label, mode: profile.discount.mode, excludedProductIds: profile.discount.excludedExternalIds }
      : null,
    categories: profile.categories,
    featured: profile.featured.map((slide) => ({ productId: slide.externalId, headline: slide.headline, eyebrow: slide.eyebrow, icon: slide.icon, focusY: slide.focusY })),
    products,
  };
}
