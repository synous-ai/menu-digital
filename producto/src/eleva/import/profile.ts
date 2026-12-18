/**
 * Per-business profile file: texts, pickup rules, promotion, featured slides,
 * category icons and card order. What the reference demo had hard-coded in
 * HTML and JS lives here as data, so a new brand needs no code change.
 */
import type { BusinessProfile, CatalogCategory, PickupRules, StoreLine } from "../domain/catalog";
import { ICON_PATHS } from "../ui/icon-paths";

export type ProfileFeatured = { externalId: string; headline: string; eyebrow: string; icon: string; focusY: number };
export type ProfileDiscount = { bps: number; label: string; mode: "demo" | "approved"; excludedExternalIds: string[] };

export type ImportProfile = {
  profile: BusinessProfile;
  pickup: PickupRules;
  discount: ProfileDiscount | null;
  categories: CatalogCategory[];
  featured: ProfileFeatured[];
  order: string[];
  imageFocus: Record<string, number>;
  notes: Record<string, string>;
  leadTimes: Record<string, number>;
};

export type ProfileCheck = { ok: true; profile: ImportProfile } | { ok: false; problems: string[] };

const str = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const isIcon = (value: unknown): value is string => typeof value === "string" && Object.hasOwn(ICON_PATHS, value);
const focus = (value: unknown) => (Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 100 ? (value as number) : 58);

export const EMPTY_PROFILE: ImportProfile = {
  profile: { tagline: "", address: "", city: "", hoursText: "", instagram: null, mapsUrl: null, benefitText: null, footerNote: "", storeLines: [] },
  pickup: { openFrom: null, openTo: null, days: null, closedDates: [], leadTimeHours: null },
  discount: null,
  categories: [],
  featured: [],
  order: [],
  imageFocus: {},
  notes: {},
  leadTimes: {},
};

export function parseProfile(raw: unknown, knownIds: Set<string>): ProfileCheck {
  const problems: string[] = [];
  const input = (raw ?? {}) as Record<string, any>;
  if (input.version !== 1) problems.push("El perfil debe ser versión 1.");

  const mapsUrl = str(input.maps_url, 400) || null;
  if (mapsUrl && !/^https:\/\/(www\.)?google\.[a-z.]+\/maps\//.test(mapsUrl)) problems.push("El enlace de mapa debe ser de Google Maps por https.");
  const instagram = str(input.instagram, 30) || null;
  if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) problems.push("Usuario de Instagram inválido.");

  const storeLines: StoreLine[] = [];
  for (const line of Array.isArray(input.store_lines) ? input.store_lines.slice(0, 6) : []) {
    if (!isIcon(line?.icon)) problems.push(`Icono desconocido en el local: «${line?.icon}».`);
    else storeLines.push({ icon: line.icon, title: str(line.title, 60), note: str(line.note, 80) });
  }

  const pickupRaw = input.pickup ?? {};
  const openFrom = pickupRaw.open_from ?? null;
  const openTo = pickupRaw.open_to ?? null;
  if ((openFrom !== null && !TIME.test(openFrom)) || (openTo !== null && !TIME.test(openTo)) || (openFrom && openTo && openFrom >= openTo)) {
    problems.push("Horario de retiro inválido.");
  }
  const days = pickupRaw.days === null || pickupRaw.days === undefined ? null : pickupRaw.days;
  if (days !== null && (!Array.isArray(days) || !days.every((day: unknown) => Number.isInteger(day) && (day as number) >= 0 && (day as number) <= 6))) {
    problems.push("Los días de atención van de 0 (domingo) a 6.");
  }
  const lead = pickupRaw.lead_time_hours ?? null;
  if (lead !== null && !(Number.isInteger(lead) && lead > 0 && lead <= 720)) problems.push("Anticipación inválida.");

  let discount: ProfileDiscount | null = null;
  if (input.discount) {
    const bps = input.discount.bps;
    const mode = input.discount.mode;
    if (!Number.isInteger(bps) || bps <= 0 || bps > 5000) problems.push("El descuento va en puntos básicos entre 1 y 5000.");
    if (mode !== "demo" && mode !== "approved") problems.push("El descuento debe indicar modo demo o approved.");
    const excluded = Array.isArray(input.discount.excluded) ? input.discount.excluded.filter((id: unknown) => typeof id === "string") : [];
    discount = { bps, mode, label: str(input.discount.label, 40) || "descuento", excludedExternalIds: excluded };
  }

  const categories: CatalogCategory[] = [];
  for (const category of Array.isArray(input.categories) ? input.categories.slice(0, 30) : []) {
    if (!isIcon(category?.icon) || !str(category?.name, 40)) problems.push(`Categoría inválida: «${category?.name}».`);
    else categories.push({ name: str(category.name, 40), icon: category.icon });
  }

  const featured: ProfileFeatured[] = [];
  for (const slide of Array.isArray(input.featured) ? input.featured.slice(0, 6) : []) {
    if (!knownIds.has(slide?.product)) problems.push(`Destacado inexistente: «${slide?.product}».`);
    else if (!isIcon(slide.icon)) problems.push(`Icono desconocido en destacado: «${slide.icon}».`);
    else featured.push({ externalId: slide.product, headline: str(slide.headline, 60), eyebrow: str(slide.eyebrow, 30), icon: slide.icon, focusY: focus(slide.focus) });
  }

  const order = (Array.isArray(input.order) ? input.order : []).filter((id: unknown): id is string => typeof id === "string");
  for (const id of order) if (!knownIds.has(id)) problems.push(`Orden con producto inexistente: «${id}».`);

  const imageFocus: Record<string, number> = {};
  for (const [id, value] of Object.entries(input.image_focus ?? {})) if (knownIds.has(id)) imageFocus[id] = focus(value);
  const notes: Record<string, string> = {};
  for (const [id, value] of Object.entries(input.product_notes ?? {})) if (knownIds.has(id)) notes[id] = str(value, 160);
  const leadTimes: Record<string, number> = {};
  for (const [id, value] of Object.entries(input.lead_time_hours ?? {})) {
    if (knownIds.has(id) && Number.isInteger(value) && (value as number) > 0) leadTimes[id] = value as number;
  }

  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    profile: {
      profile: {
        tagline: str(input.tagline, 120),
        address: str(input.address, 120),
        city: str(input.city, 80),
        hoursText: str(input.hours_text, 80),
        instagram,
        mapsUrl,
        benefitText: str(input.benefit_text, 80) || null,
        footerNote: str(input.footer_note, 80),
        storeLines,
      },
      pickup: { openFrom, openTo, days, closedDates: [], leadTimeHours: lead },
      discount,
      categories,
      featured,
      order,
      imageFocus,
      notes,
      leadTimes,
    },
  };
}
