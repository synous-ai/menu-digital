/**
 * Idempotent catalog import keyed by (business_id, external_source, external_id).
 *
 * - The same file twice creates nothing new.
 * - Products missing from a later export are reported, never deleted.
 * - Fields the owner edited by hand are kept; a differing source value is a conflict.
 * - An unknown id that looks like a renamed product is held for reconciliation.
 * - A dry run executes the very same steps and rolls them back.
 */
import type { ImportDocument, ImportItem } from "../import/contract";
import { positionsFor, groupKeyFor } from "../import/fixture-adapter";
import type { ImportProfile } from "../import/profile";
import type { ProcessedImage } from "../images";
import { storeImage } from "../images";
import { audit, one, type Db, type Q } from "./types";

export type ImportConflict = { externalId: string; field: string; current: unknown; incoming: unknown };
export type ImportReport = {
  business: { id: string; slug: string; created: boolean };
  created: string[];
  updated: string[];
  unchanged: string[];
  conflicts: ImportConflict[];
  reconcile: { externalId: string; candidate: string }[];
  missing: string[];
  photos: { files: number; distinct: number; newRows: number; reused: number };
  dryRun: boolean;
};

type Existing = {
  id: string;
  external_id: string;
  name: string;
  description: string;
  price_mode: "fixed" | "quote";
  price_cents: number | null;
  presentation: string | null;
  image_id: string | null;
  image_sha: string | null;
  owner_edited: string[];
};

class DryRunRollback extends Error {
  constructor(readonly report: ImportReport) {
    super("dry-run");
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const folded = (text: string | null) => (text ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

export type ImportInput = {
  slug: string;
  source: string;
  doc: ImportDocument;
  profile: ImportProfile | null;
  /** Images already processed, keyed by the relative path used in the document. */
  images: Map<string, ProcessedImage>;
  actor: string;
  dryRun: boolean;
  /** Status for a business created by this import. */
  newStatus?: "draft" | "demo";
};

export async function runImport(db: Db, input: ImportInput): Promise<ImportReport> {
  try {
    const report = await db.transaction(async (query) => {
      const result = await applyImport(query, input);
      if (input.dryRun) throw new DryRunRollback(result);
      return result;
    });
    return report;
  } catch (error) {
    if (error instanceof DryRunRollback) return error.report;
    throw error;
  }
}

async function applyImport(query: Q, input: ImportInput): Promise<ImportReport> {
  const { doc, profile, images } = input;
  let business = await one<{ id: string; slug: string }>(query, "select id, slug from businesses where slug = $1 for update", [input.slug]);
  const created = !business;
  if (!business) {
    business = await one<{ id: string; slug: string }>(
      query,
      `insert into businesses (name, slug, whatsapp, currency, timezone, locale, status, payment_methods)
       values ($1, $2, $3, $4, $5, $6, $7, 'Efectivo') returning id, slug`,
      [doc.name, input.slug, doc.whatsappCandidate ?? "", doc.currency, doc.timezone, doc.locale, input.newStatus ?? "demo"],
    );
  }
  const businessId = business!.id;
  const report: ImportReport = {
    business: { id: businessId, slug: business!.slug, created },
    created: [],
    updated: [],
    unchanged: [],
    conflicts: [],
    reconcile: [],
    missing: [],
    photos: { files: 0, distinct: 0, newRows: 0, reused: 0 },
    dryRun: input.dryRun,
  };

  /* Photos: one stored row per distinct source content. */
  const imageIds = new Map<string, string>();
  const shaOf = new Map<string, string>();
  const distinct = new Set<string>();
  const usedPaths = [...new Set([doc.logoPath, ...doc.items.map((item) => item.imagePath)].filter((path): path is string => !!path))];
  for (const path of usedPaths) {
    const image = images.get(path);
    if (!image) continue;
    report.photos.files += 1;
    distinct.add(image.sourceSha256);
    shaOf.set(path, image.sourceSha256);
    const stored = await storeImage(query, businessId, image);
    imageIds.set(path, stored.id);
    if (stored.reused) report.photos.reused += 1;
    else report.photos.newRows += 1;
  }
  report.photos.distinct = distinct.size;

  /* Categories by name within the business. */
  const categoryIds = new Map<string, string>();
  let shopChanged = false;
  const order = profile?.categories.map((category) => category.name) ?? [];
  const names = [...new Set([...order, ...doc.items.map((item) => item.category)])];
  for (const [index, name] of names.entries()) {
    const icon = profile?.categories.find((category) => category.name === name)?.icon ?? "LayoutGrid";
    const found = await one<{ id: string }>(query, "select id from categories where business_id = $1 and name = $2", [businessId, name]);
    if (found) {
      categoryIds.set(name, found.id);
      if (profile) {
        const touched = await query(
          "update categories set icon = $3, position = $4 where business_id = $1 and id = $2 and (icon is distinct from $3 or position <> $4) returning id",
          [businessId, found.id, icon, index],
        );
        if (touched.length) shopChanged = true;
      }
    } else {
      const row = await one<{ id: string }>(
        query,
        "insert into categories (business_id, name, position, icon) values ($1, $2, $3, $4) returning id",
        [businessId, name, index, icon],
      );
      categoryIds.set(name, row!.id);
      shopChanged = true;
    }
  }

  const existing = await query<Existing>(
    `select p.id, p.external_id, p.name, p.description, p.price_mode, p.price_cents, p.presentation, p.image_id,
            i.source_sha256 as image_sha, p.owner_edited
       from products p left join images i on i.business_id = p.business_id and i.id = p.image_id
      where p.business_id = $1 and p.external_source = $2`,
    [businessId, input.source],
  );
  const byExternal = new Map(existing.map((row) => [row.external_id, row]));
  const incomingIds = new Set(doc.items.map((item) => item.externalId));
  const missing = existing.filter((row) => !incomingIds.has(row.external_id));
  report.missing = missing.map((row) => row.external_id);
  const positions = profile ? positionsFor(doc, profile) : new Map(doc.items.map((item, index) => [item.externalId, index]));
  const productIds = new Map<string, string>();

  for (const item of doc.items) {
    const current = byExternal.get(item.externalId);
    const imageId = item.imagePath ? imageIds.get(item.imagePath) ?? null : null;
    const common = {
      category: categoryIds.get(item.category)!,
      presentation: item.presentation,
      groupKey: groupKeyFor(doc.groups, item.externalId),
      byRequest: item.byRequest,
      options: item.options.length ? JSON.stringify(item.options) : "",
      position: positions.get(item.externalId) ?? 0,
      focus: profile?.imageFocus[item.externalId] ?? 58,
      note: profile?.notes[item.externalId] ?? null,
      lead: profile?.leadTimes[item.externalId] ?? null,
      review: JSON.stringify(item.review),
    };
    if (!current) {
      const candidate = missing.find((row) => folded(row.name) === folded(item.title) && folded(row.presentation) === folded(item.presentation));
      if (candidate) {
        report.reconcile.push({ externalId: item.externalId, candidate: candidate.external_id });
        continue;
      }
      const row = await one<{ id: string }>(
        query,
        `insert into products (business_id, category_id, name, description, price_mode, price_cents, image_id, external_source, external_id,
                               presentation, group_key, by_request, options, position, image_focus, note, lead_time_hours, review, import_values)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19) returning id`,
        [
          businessId, common.category, item.title, item.description, item.priceMode, item.priceCents, imageId, input.source, item.externalId,
          common.presentation, common.groupKey, common.byRequest, common.options, common.position, common.focus, common.note, common.lead, common.review,
          JSON.stringify(importValues(item, item.imagePath ? shaOf.get(item.imagePath) ?? null : null)),
        ],
      );
      productIds.set(item.externalId, row!.id);
      report.created.push(item.externalId);
      continue;
    }

    productIds.set(item.externalId, current.id);
    const edited = new Set(current.owner_edited ?? []);
    const incomingSha = item.imagePath ? shaOf.get(item.imagePath) ?? null : null;
    const fields: Record<string, { current: unknown; incoming: unknown }> = {
      title: { current: current.name, incoming: item.title },
      description: { current: current.description, incoming: item.description },
      price: { current: { mode: current.price_mode, cents: current.price_cents === null ? null : Number(current.price_cents) }, incoming: { mode: item.priceMode, cents: item.priceCents } },
    };
    // A photo that is missing, skipped or rejected carries no information: it never removes the current one.
    if (incomingSha !== null) fields.image = { current: current.image_sha, incoming: incomingSha };
    const apply: Record<string, boolean> = {};
    let changed = false;
    for (const [field, value] of Object.entries(fields)) {
      if (same(value.current, value.incoming)) continue;
      if (edited.has(field)) report.conflicts.push({ externalId: item.externalId, field, current: value.current, incoming: value.incoming });
      else {
        apply[field] = true;
        changed = true;
      }
    }
    const result = await one<{ touched: boolean }>(
      query,
      `update products set
          name        = case when $3 then $4 else name end,
          description = case when $5 then $6 else description end,
          price_mode  = case when $7 then $8 else price_mode end,
          price_cents = case when $7 then $9::integer else price_cents end,
          image_id    = case when $10 then $11::uuid else image_id end,
          category_id = $12, presentation = $13, group_key = $14, by_request = $15, options = $16, position = $17,
          image_focus = $18, note = $19, lead_time_hours = $20, review = $21, import_values = $22,
          version     = case when $23 then version + 1 else version end,
          updated_at  = case when $23 then now() else updated_at end
        where id = $1 and business_id = $2
        returning true as touched`,
      [
        current.id, businessId,
        !!apply.title, item.title, !!apply.description, item.description,
        !!apply.price, item.priceMode, item.priceCents, !!apply.image, imageId,
        common.category, common.presentation, common.groupKey, common.byRequest, common.options, common.position,
        common.focus, common.note, common.lead, common.review, JSON.stringify(importValues(item, incomingSha)), changed,
      ],
    );
    if (result && changed) report.updated.push(item.externalId);
    else report.unchanged.push(item.externalId);
  }

  if (profile && (await applyProfile(query, businessId, doc, profile, productIds, doc.logoPath ? imageIds.get(doc.logoPath) ?? null : null))) shopChanged = true;
  // Only a real change opens a new draft version, so re-running an import does not ask for a new publication.
  if (report.created.length || report.updated.length || shopChanged) {
    await query("update businesses set draft_version = draft_version + 1, updated_at = now() where id = $1", [businessId]);
  }
  await audit(query, {
    businessId,
    actorId: null,
    actorLabel: input.actor,
    action: input.dryRun ? "import.dry_run" : "import.apply",
    detail: { created: report.created.length, updated: report.updated.length, conflicts: report.conflicts.length, missing: report.missing.length },
  });
  return report;
}

function importValues(item: ImportItem, imageSha: string | null) {
  return { title: item.title, description: item.description, price: { mode: item.priceMode, cents: item.priceCents }, image: imageSha };
}

async function applyProfile(query: Q, businessId: string, doc: ImportDocument, profile: ImportProfile, productIds: Map<string, string>, logoId: string | null): Promise<boolean> {
  const featured = profile.featured
    .filter((slide) => productIds.has(slide.externalId))
    .map((slide) => ({ productId: productIds.get(slide.externalId)!, headline: slide.headline, eyebrow: slide.eyebrow, icon: slide.icon, focusY: slide.focusY }));
  const discount = profile.discount
    ? {
        bps: profile.discount.bps,
        label: profile.discount.label,
        mode: profile.discount.mode,
        excludedProductIds: profile.discount.excludedExternalIds.map((id) => productIds.get(id)).filter(Boolean),
      }
    : null;
  const touched = await query(
    `update businesses set profile = $2, pickup = $3, discount = $4, featured = $5,
            theme = coalesce($6, theme), logo_image_id = coalesce($7, logo_image_id)
      where id = $1
        and (profile is distinct from $2::jsonb or pickup is distinct from $3::jsonb or discount is distinct from $4::jsonb
             or featured is distinct from $5::jsonb or ($6::jsonb is not null and theme is distinct from $6::jsonb)
             or ($7::uuid is not null and logo_image_id is distinct from $7::uuid))
      returning id`,
    [businessId, JSON.stringify(profile.profile), JSON.stringify(profile.pickup), discount ? JSON.stringify(discount) : null, JSON.stringify(featured),
     doc.theme ? JSON.stringify(doc.theme) : null, logoId],
  );
  return touched.length > 0;
}
