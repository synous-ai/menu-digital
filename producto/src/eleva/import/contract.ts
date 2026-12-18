/**
 * Validation of the kit's normalized catalog (datos/*.normalizado.json) and of
 * the per-business profile file. Pure functions: no disk, no database.
 * An imported file is data only: paths, links or instructions inside it are
 * never followed blindly.
 */
import { createHash } from "node:crypto";
import type { PriceMode, PublicOptionGroup } from "../domain/catalog";
import { isValidPriceCents } from "../domain/money";
import { parseTheme, type ThemeConfig } from "../domain/theme";

export const IMPORT_LIMITS = { items: 1000, title: 80, description: 600, category: 40, presentation: 60, externalId: 200 };
export const OPTION_LIMITS = { groups: 8, choices: 20, name: 40 };

export type ImportItem = {
  externalId: string;
  title: string;
  description: string;
  category: string;
  presentation: string | null;
  priceMode: PriceMode;
  priceCents: number | null;
  byRequest: boolean;
  options: PublicOptionGroup[];
  imagePath: string | null;
  review: string[];
  sourceCollections: string[];
};

export type ImportDocument = {
  slug: string;
  name: string;
  source: string;
  locale: string;
  currency: string;
  timezone: string;
  whatsappCandidate: string | null;
  logoPath: string | null;
  theme: ThemeConfig | null;
  groups: string[][];
  featured: string[];
  items: ImportItem[];
};

export type ImportCheck = { ok: true; doc: ImportDocument; warnings: string[] } | { ok: false; problems: string[] };

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max) : "";

/** Relative, forward-slash path inside the asset root. Rejects absolute paths, drive letters, "..", links and URLs. */
export function safeRelativePath(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > 200) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.includes("\\") || value.includes("\0") || value.startsWith("/")) return null;
  const parts = value.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) return null;
  if (!/^[A-Za-z0-9._/-]+$/.test(value)) return null;
  return value;
}

/** Stable id from text, within [a-z0-9]{4,16}; collisions get a numeric suffix. */
export function stableId(seed: string, used: Set<string>): string {
  const base = createHash("sha256").update(seed).digest("hex").slice(0, 10);
  let id = base;
  for (let n = 2; used.has(id); n++) id = `${base}${n}`.slice(0, 16);
  used.add(id);
  return id;
}

function parseOptions(raw: unknown, itemId: string, problems: string[]): PublicOptionGroup[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    problems.push(`«${itemId}»: las opciones deben ser una lista.`);
    return [];
  }
  if (raw.length > OPTION_LIMITS.groups) problems.push(`«${itemId}»: más de ${OPTION_LIMITS.groups} grupos de opciones.`);
  const used = new Set<string>();
  const groups: PublicOptionGroup[] = [];
  for (const entry of raw.slice(0, OPTION_LIMITS.groups)) {
    const group = (entry ?? {}) as { name?: unknown; min?: unknown; max?: unknown; choices?: unknown };
    const name = text(group.name, 200);
    if (!name || name.length > OPTION_LIMITS.name) {
      problems.push(`«${itemId}»: grupo de opciones sin nombre o con más de ${OPTION_LIMITS.name} caracteres.`);
      continue;
    }
    const rawChoices = Array.isArray(group.choices) ? group.choices : [];
    if (rawChoices.length === 0 || rawChoices.length > OPTION_LIMITS.choices) {
      problems.push(`«${itemId}» · ${name}: entre 1 y ${OPTION_LIMITS.choices} elecciones.`);
      continue;
    }
    const groupId = stableId(`${itemId}|group|${name}`, used);
    const choiceIds = new Set<string>();
    const names = new Set<string>();
    const choices = [];
    for (const rawChoice of rawChoices) {
      const label = text(typeof rawChoice === "string" ? rawChoice : (rawChoice as { name?: unknown })?.name, 200);
      const extra = typeof rawChoice === "object" && rawChoice !== null ? (rawChoice as { extra_cents?: unknown }).extra_cents : 0;
      if (!label || label.length > OPTION_LIMITS.name) {
        problems.push(`«${itemId}» · ${name}: elección vacía o con más de ${OPTION_LIMITS.name} caracteres.`);
        continue;
      }
      if (names.has(label.toLowerCase())) {
        problems.push(`«${itemId}» · ${name}: «${label}» está repetida.`);
        continue;
      }
      names.add(label.toLowerCase());
      const extraCents = extra === undefined || extra === null ? 0 : extra;
      if (!Number.isSafeInteger(extraCents) || (extraCents as number) < 0) {
        problems.push(`«${itemId}» · ${label}: recargo inválido.`);
        continue;
      }
      choices.push({ id: stableId(`${itemId}|${name}|${label}`, choiceIds), name: label, extraCents: extraCents as number, available: true });
    }
    const min = Number.isInteger(group.min) ? (group.min as number) : 0;
    const max = Number.isInteger(group.max) ? (group.max as number) : 1;
    if (min < 0 || max < 1 || min > max || max > choices.length) {
      problems.push(`«${itemId}» · ${name}: mínimo y máximo incompatibles con las elecciones.`);
      continue;
    }
    groups.push({ id: groupId, name, min, max, choices });
  }
  return groups;
}

export function parseImportDocument(raw: unknown): ImportCheck {
  const problems: string[] = [];
  const warnings: string[] = [];
  const doc = (raw ?? {}) as Record<string, unknown>;
  if (doc.version !== 1) problems.push("Se espera un archivo de catálogo versión 1.");
  const slug = text(doc.slug, 40);
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/.test(slug) || slug.includes("--")) problems.push("El slug del archivo es inválido.");
  const business = (doc.business ?? {}) as Record<string, unknown>;
  const name = text(business.name, 60);
  if (name.length < 2) problems.push("Falta el nombre del negocio.");
  if (business.currency !== "ARS" || business.locale !== "es-AR") problems.push("Este piloto admite solo ARS y es-AR.");
  const timezone = text(business.timezone, 60) || "America/Argentina/Buenos_Aires";
  try {
    new Intl.DateTimeFormat("es-AR", { timeZone: timezone });
  } catch {
    problems.push("Zona horaria desconocida.");
  }
  const candidate = text(business.whatsapp_candidate, 20);
  const whatsappCandidate = /^[1-9]\d{7,14}$/.test(candidate) ? candidate : null;
  if (candidate && !whatsappCandidate) warnings.push("El WhatsApp candidato no tiene formato internacional; se ignora.");

  let theme: ThemeConfig | null = null;
  if (doc.demo_theme !== undefined) {
    const parsed = parseTheme(doc.demo_theme);
    if (parsed.ok) theme = parsed.theme;
    else problems.push(...parsed.problems);
  }

  const logoPath = doc.logo === null || doc.logo === undefined ? null : safeRelativePath(doc.logo);
  if (doc.logo && !logoPath) problems.push("La ruta del logo no es una ruta relativa segura.");

  const rawItems = Array.isArray(doc.items) ? doc.items : [];
  if (rawItems.length === 0 || rawItems.length > IMPORT_LIMITS.items) problems.push(`Se esperan entre 1 y ${IMPORT_LIMITS.items} artículos.`);
  const items: ImportItem[] = [];
  const seen = new Set<string>();
  rawItems.slice(0, IMPORT_LIMITS.items).forEach((entry, index) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const externalId = text(row.external_id, IMPORT_LIMITS.externalId + 1);
    const where = externalId || `fila ${index + 1}`;
    if (!externalId || externalId.length > IMPORT_LIMITS.externalId) return void problems.push(`Fila ${index + 1}: identificador de origen vacío o demasiado largo.`);
    if (seen.has(externalId)) return void problems.push(`«${externalId}» está repetido.`);
    seen.add(externalId);
    const title = text(row.title, 500);
    if (!title || title.length > IMPORT_LIMITS.title) problems.push(`«${where}»: título vacío o de más de ${IMPORT_LIMITS.title} caracteres.`);
    const description = text(row.description, 5000);
    if (description.length > IMPORT_LIMITS.description) problems.push(`«${where}»: descripción de más de ${IMPORT_LIMITS.description} caracteres.`);
    const category = text(row.category, 200) || "Por clasificar";
    if (category.length > IMPORT_LIMITS.category) problems.push(`«${where}»: categoría demasiado larga.`);
    const presentation = text(row.display_format, 200) || null;
    if (presentation && presentation.length > IMPORT_LIMITS.presentation) problems.push(`«${where}»: presentación demasiado larga.`);

    const priceMode = row.price_mode === "quote" ? "quote" : row.price_mode === "fixed" ? "fixed" : null;
    let priceCents: number | null = null;
    if (priceMode === null) problems.push(`«${where}»: price_mode debe ser fixed o quote.`);
    else if (priceMode === "fixed") {
      if (isValidPriceCents(row.price_cents)) priceCents = row.price_cents;
      else problems.push(`«${where}»: un precio fijo exige centavos enteros positivos.`);
    } else if (row.price_cents !== null && row.price_cents !== undefined) {
      problems.push(`«${where}»: un producto a consultar no lleva importe.`);
    }

    const imagePath = row.image === null || row.image === undefined || row.image === "" ? null : safeRelativePath(row.image);
    if (row.image && !imagePath) problems.push(`«${where}»: la ruta de la foto no es relativa y segura.`);

    const review = Array.isArray(row.review) ? row.review.filter((flag): flag is string => typeof flag === "string").map((flag) => flag.slice(0, 60)).slice(0, 20) : [];
    const collections = Array.isArray(row.source_collections) ? row.source_collections.map((value) => text(value, 120)).filter(Boolean).slice(0, 10) : [];

    items.push({
      externalId,
      title: title.slice(0, IMPORT_LIMITS.title),
      description: description.slice(0, IMPORT_LIMITS.description),
      category: category.slice(0, IMPORT_LIMITS.category),
      presentation: presentation?.slice(0, IMPORT_LIMITS.presentation) ?? null,
      priceMode: priceMode ?? "quote",
      priceCents,
      byRequest: row.by_request === true,
      options: parseOptions(row.options_proposed, externalId, problems),
      imagePath,
      review,
      sourceCollections: collections,
    });
  });

  const ids = new Set(items.map((item) => item.externalId));
  const groups: string[][] = [];
  const grouped = new Set<string>();
  for (const group of Array.isArray(doc.suggested_groups) ? doc.suggested_groups : []) {
    if (!Array.isArray(group) || group.length < 2 || !group.every((id) => typeof id === "string" && ids.has(id) && !grouped.has(id))) {
      problems.push("Una agrupación sugerida referencia productos inexistentes o repetidos.");
      continue;
    }
    group.forEach((id) => grouped.add(id));
    groups.push(group as string[]);
  }
  const featured = (Array.isArray(doc.featured) ? doc.featured : []).filter((id): id is string => typeof id === "string");
  for (const id of featured) if (!ids.has(id)) problems.push(`Destacado inexistente: «${id}».`);

  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    warnings,
    doc: {
      slug,
      name,
      source: text(doc.source, 80) || "catalog-file",
      locale: "es-AR",
      currency: "ARS",
      timezone,
      whatsappCandidate,
      logoPath,
      theme,
      groups,
      featured,
      items,
    },
  };
}

/** Counters for the import preview (the kit's acceptance numbers). */
export function describeImport(doc: ImportDocument) {
  const grouped = doc.groups.reduce((sum, group) => sum + group.length - 1, 0);
  return {
    rows: doc.items.length,
    fixed: doc.items.filter((item) => item.priceMode === "fixed").length,
    quote: doc.items.filter((item) => item.priceMode === "quote").length,
    byRequest: doc.items.filter((item) => item.byRequest).length,
    withPhoto: doc.items.filter((item) => item.imagePath).length,
    categories: new Set(doc.items.map((item) => item.category)).size,
    groups: doc.groups.length,
    configurable: doc.items.filter((item) => item.options.length > 0).length,
    cards: doc.items.length - grouped,
  };
}
