/**
 * Catalog persistence: draft tables, immutable published revisions and
 * owner edits with optimistic concurrency. Every query carries business_id.
 */
import type {
  BusinessProfile,
  BusinessStatus,
  CatalogProduct,
  CatalogSnapshot,
  DiscountRule,
  FeaturedSlide,
  PickupRules,
  PublicOptionGroup,
} from "../domain/catalog";
import { isValidPriceCents } from "../domain/money";
import { DEFAULT_THEME, parseTheme } from "../domain/theme";
import { audit, one, type Q } from "./types";

export const imageSrc = (imageId: string) => `/img/${imageId}`;

/** Reads option groups stored as JSON text. Accepts Comanda's legacy shape; costs never leave the server. */
export function toPublicOptions(text: string | null | undefined): PublicOptionGroup[] {
  if (!text) return [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const isId = (value: unknown): value is string => typeof value === "string" && /^[a-z0-9]{4,16}$/.test(value);
  return raw.flatMap((group: any) => {
    if (!group || !isId(group.id) || !Array.isArray(group.choices)) return [];
    const choices = group.choices
      .filter((choice: any) => choice && isId(choice.id) && typeof choice.name === "string")
      .map((choice: any) => ({
        id: choice.id,
        name: String(choice.name).slice(0, 40),
        extraCents: Number.isSafeInteger(choice.extraCents ?? choice.priceCents) ? Math.max(0, choice.extraCents ?? choice.priceCents) : 0,
        available: choice.available !== false,
      }));
    if (!choices.length) return [];
    const max = Math.min(Math.max(1, Number(group.max) || 1), choices.length);
    return [{ id: group.id, name: String(group.name ?? "").slice(0, 40), min: Math.min(Math.max(0, Number(group.min) || 0), max), max, choices }];
  });
}

type BusinessRow = {
  id: string;
  slug: string;
  name: string;
  status: BusinessStatus;
  locale: string;
  currency: string;
  timezone: string;
  logo_image_id: string | null;
  theme: unknown;
  profile: Partial<BusinessProfile>;
  pickup: Partial<PickupRules>;
  discount: DiscountRule | null;
  featured: FeaturedSlide[];
  draft_version: number;
};

const EMPTY_PROFILE: BusinessProfile = {
  tagline: "",
  address: "",
  city: "",
  hoursText: "",
  instagram: null,
  mapsUrl: null,
  benefitText: null,
  footerNote: "",
  storeLines: [],
};

/** Builds the current draft as a CatalogSnapshot (same contract as the published revision). */
export async function buildDraftSnapshot(query: Q, businessId: string): Promise<CatalogSnapshot | null> {
  const business = await one<BusinessRow>(
    query,
    `select id, slug, name, status, locale, currency, timezone, logo_image_id, theme, profile, pickup, discount, featured, draft_version
       from businesses where id = $1`,
    [businessId],
  );
  if (!business) return null;
  const categories = await query<{ name: string; icon: string }>(
    `select name, icon from categories where business_id = $1 and visible order by position, name`,
    [businessId],
  );
  const rows = await query<{
    id: string; name: string; description: string; price_mode: "fixed" | "quote"; price_cents: number | null; presentation: string | null;
    group_key: string | null; by_request: boolean; is_available: boolean; lead_time_hours: number | null; options: string;
    image_id: string | null; image_focus: number; note: string | null; position: number; category: string;
  }>(
    `select p.id, p.name, p.description, p.price_mode, p.price_cents, p.presentation, p.group_key, p.by_request, p.is_available,
            p.lead_time_hours, p.options, p.image_id, p.image_focus, p.note, p.position, c.name as category
       from products p join categories c on c.business_id = p.business_id and c.id = p.category_id
      where p.business_id = $1 and p.archived_at is null and c.visible
      order by p.position, p.name`,
    [businessId],
  );
  const products: CatalogProduct[] = rows.map((row) => ({
    id: row.id,
    groupKey: row.group_key,
    title: row.name,
    presentation: row.presentation,
    category: row.category,
    description: row.description,
    priceMode: row.price_mode,
    priceCents: row.price_mode === "fixed" ? Number(row.price_cents) : null,
    byRequest: row.by_request,
    paused: !row.is_available,
    leadTimeHours: row.lead_time_hours,
    options: toPublicOptions(row.options),
    image: row.image_id ? { src: imageSrc(row.image_id), focusY: row.image_focus } : null,
    note: row.note,
    position: row.position,
  }));
  const ids = new Set(products.map((product) => product.id));
  const theme = parseTheme(business.theme);
  const pickup = business.pickup ?? {};
  return {
    businessId: business.id,
    slug: business.slug,
    name: business.name,
    status: business.status,
    version: `d${business.draft_version}`,
    locale: business.locale,
    currency: business.currency,
    timezone: business.timezone,
    logo: business.logo_image_id ? { src: imageSrc(business.logo_image_id), focusY: 50 } : null,
    theme: theme.ok ? theme.theme : DEFAULT_THEME,
    profile: { ...EMPTY_PROFILE, ...(business.profile ?? {}) },
    pickup: {
      openFrom: pickup.openFrom ?? null,
      openTo: pickup.openTo ?? null,
      days: pickup.days ?? null,
      closedDates: pickup.closedDates ?? [],
      leadTimeHours: pickup.leadTimeHours ?? null,
    },
    // A promotion shown in a sample only applies live once the owner approved it.
    discount:
      business.discount && isValidDiscount(business.discount) && (business.status !== "live" || business.discount.mode === "approved")
        ? business.discount
        : null,
    categories,
    featured: (business.featured ?? []).filter((slide) => ids.has(slide.productId)),
    products,
  };
}

const isValidDiscount = (rule: DiscountRule) => Number.isInteger(rule.bps) && rule.bps > 0 && rule.bps <= 5000 && (rule.mode === "demo" || rule.mode === "approved");

/** Image ids a snapshot needs; kept with the revision so those images stay servable and are never purged. */
export function snapshotImageIds(snapshot: CatalogSnapshot): string[] {
  const ids = new Set<string>();
  const add = (src: string | undefined) => {
    const match = src ? /^\/img\/([0-9a-f-]{36})$/.exec(src) : null;
    if (match) ids.add(match[1]);
  };
  add(snapshot.logo?.src);
  snapshot.products.forEach((product) => add(product.image?.src));
  return [...ids];
}

export type PublishResult = { ok: true; number: number } | { ok: false; reason: "not_found" | "owner_required" | "archived" };

/** Publishes the current draft as a new immutable revision, in one transaction. */
export async function publishRevision(query: Q, businessId: string, actorId: string | null, kind: "publish" | "restore" = "publish"): Promise<PublishResult> {
  const business = await one<{ status: BusinessStatus; owners: number }>(
    query,
    `select b.status, (select count(*)::int from business_memberships m where m.business_id = b.id and m.role = 'owner') as owners
       from businesses b where b.id = $1 for update`,
    [businessId],
  );
  if (!business) return { ok: false, reason: "not_found" };
  if (business.status === "archived") return { ok: false, reason: "archived" };
  if (business.status === "live" && business.owners === 0) return { ok: false, reason: "owner_required" };
  const snapshot = await buildDraftSnapshot(query, businessId);
  if (!snapshot) return { ok: false, reason: "not_found" };
  const next = await one<{ n: number }>(query, "select coalesce(max(number), 0) + 1 as n from catalog_revisions where business_id = $1", [businessId]);
  const revision = await one<{ id: string; number: number }>(
    query,
    `insert into catalog_revisions (business_id, number, kind, snapshot, image_ids, author_id)
     values ($1, $2, $3, $4, $5, $6) returning id, number`,
    [businessId, next!.n, kind, JSON.stringify(snapshot), snapshotImageIds(snapshot), actorId],
  );
  await query("update businesses set published_revision_id = $2, updated_at = now() where id = $1", [businessId, revision!.id]);
  await audit(query, { businessId, actorId, action: "catalog.publish", objectType: "catalog_revision", objectId: String(revision!.number) });
  return { ok: true, number: revision!.number };
}

/** draftVersion: current draft; publishedDraftVersion: draft version that the revision captured. */
export type PublishedMenu = { snapshot: CatalogSnapshot; revision: number; draftVersion: number; publishedDraftVersion: number };

/** Published revision of a business, whatever its status; callers decide visibility. */
export async function loadPublished(query: Q, slug: string): Promise<PublishedMenu | null> {
  const row = await one<{ snapshot: CatalogSnapshot; number: number; status: BusinessStatus; draft_version: number }>(
    query,
    `select r.snapshot, r.number, b.status, b.draft_version
       from businesses b join catalog_revisions r on r.business_id = b.id and r.id = b.published_revision_id
      where b.slug = $1`,
    [slug],
  );
  if (!row) return null;
  return {
    snapshot: { ...row.snapshot, status: row.status, version: `r${row.number}` },
    revision: row.number,
    draftVersion: row.draft_version,
    publishedDraftVersion: Number(String(row.snapshot.version).slice(1)),
  };
}

/* ---------- Owner edits ---------- */

export type ProductPatch = {
  title?: string;
  description?: string;
  priceMode?: "fixed" | "quote";
  priceCents?: number | null;
  available?: boolean;
  imageId?: string | null;
};

export type EditResult =
  | { ok: true; version: number }
  | { ok: false; reason: "not_found" | "conflict" | "invalid"; message: string; currentVersion?: number };

export const PRODUCT_LIMITS = { title: 80, description: 600 };

export function validatePatch(patch: ProductPatch): string | null {
  if (patch.title !== undefined && (patch.title.trim().length < 2 || patch.title.trim().length > PRODUCT_LIMITS.title)) {
    return `El nombre debe tener entre 2 y ${PRODUCT_LIMITS.title} caracteres.`;
  }
  if (patch.description !== undefined && patch.description.length > PRODUCT_LIMITS.description) {
    return `La descripción admite hasta ${PRODUCT_LIMITS.description} caracteres.`;
  }
  if (patch.priceMode === "fixed" && !isValidPriceCents(patch.priceCents)) return "Ingresá un precio mayor a cero.";
  if (patch.priceMode === "quote" && patch.priceCents !== null && patch.priceCents !== undefined) return "Un producto a consultar no lleva precio.";
  if (patch.priceMode === undefined && patch.priceCents !== undefined) return "Indicá si el precio es fijo o a consultar.";
  return null;
}

const FIELD_OF: Record<keyof ProductPatch, string> = {
  title: "title",
  description: "description",
  priceMode: "price",
  priceCents: "price",
  available: "available",
  imageId: "image",
};

/**
 * Updates one product only if it still has the version the editor saw.
 * The first save wins; the second gets a conflict to resolve.
 */
export async function updateProduct(
  query: Q,
  businessId: string,
  productId: string,
  expectedVersion: number,
  patch: ProductPatch,
  actorId: string,
): Promise<EditResult> {
  const problem = validatePatch(patch);
  if (problem) return { ok: false, reason: "invalid", message: problem };
  const fields = [...new Set(Object.keys(patch).map((key) => FIELD_OF[key as keyof ProductPatch]))];
  const row = await one<{ version: number }>(
    query,
    `update products set
        name         = coalesce($4, name),
        description  = coalesce($5, description),
        price_mode   = case when $6::text is null then price_mode else $6 end,
        price_cents  = case when $6::text is null then price_cents else $7::integer end,
        is_available = coalesce($8, is_available),
        image_id     = case when $9::boolean then $10::uuid else image_id end,
        owner_edited = (select coalesce(jsonb_agg(distinct value), '[]'::jsonb)
                          from jsonb_array_elements_text(owner_edited || $11::jsonb) as value),
        version      = version + 1,
        updated_at   = now(),
        updated_by   = $12
      where id = $1 and business_id = $2 and version = $3 and archived_at is null
      returning version`,
    [
      productId,
      businessId,
      expectedVersion,
      patch.title?.trim() ?? null,
      patch.description?.trim() ?? null,
      patch.priceMode ?? null,
      patch.priceMode === "fixed" ? patch.priceCents : null,
      patch.available ?? null,
      patch.imageId !== undefined,
      patch.imageId ?? null,
      JSON.stringify(fields),
      actorId,
    ],
  );
  if (!row) {
    const current = await one<{ version: number }>(query, "select version from products where id = $1 and business_id = $2 and archived_at is null", [productId, businessId]);
    if (!current) return { ok: false, reason: "not_found", message: "Ese producto no existe en esta carta." };
    return {
      ok: false,
      reason: "conflict",
      currentVersion: current.version,
      message: "Alguien guardó otro cambio en este producto mientras lo editabas. Revisá la versión actual y volvé a aplicar tu cambio.",
    };
  }
  await query("update businesses set draft_version = draft_version + 1, updated_at = now() where id = $1", [businessId]);
  await audit(query, { businessId, actorId, action: "product.update", objectType: "product", objectId: productId, detail: { fields } });
  return { ok: true, version: row.version };
}

export type PanelProduct = {
  id: string;
  title: string;
  category: string;
  presentation: string | null;
  priceMode: "fixed" | "quote";
  priceCents: number | null;
  available: boolean;
  byRequest: boolean;
  description: string;
  imageId: string | null;
  version: number;
  review: string[];
  ownerEdited: string[];
};

export async function listPanelProducts(query: Q, businessId: string): Promise<PanelProduct[]> {
  const rows = await query<{
    id: string; name: string; category: string; presentation: string | null; price_mode: "fixed" | "quote"; price_cents: number | null;
    is_available: boolean; by_request: boolean; description: string; image_id: string | null; version: number; review: string[]; owner_edited: string[];
  }>(
    `select p.id, p.name, c.name as category, p.presentation, p.price_mode, p.price_cents, p.is_available, p.by_request, p.description,
            p.image_id, p.version, p.review, p.owner_edited
       from products p join categories c on c.business_id = p.business_id and c.id = p.category_id
      where p.business_id = $1 and p.archived_at is null
      order by p.position, p.name`,
    [businessId],
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.name,
    category: row.category,
    presentation: row.presentation,
    priceMode: row.price_mode,
    priceCents: row.price_cents === null ? null : Number(row.price_cents),
    available: row.is_available,
    byRequest: row.by_request,
    description: row.description,
    imageId: row.image_id,
    version: row.version,
    review: row.review ?? [],
    ownerEdited: row.owner_edited ?? [],
  }));
}

export async function getPanelProduct(query: Q, businessId: string, productId: string): Promise<PanelProduct | null> {
  return (await listPanelProducts(query, businessId)).find((product) => product.id === productId) ?? null;
}

/* ---------- Image access ---------- */

export type StoredImage = { mime: string; bytes: Uint8Array; businessId: string };

/**
 * An image is public only when it belongs to a live business and is part of
 * its published revision (or is its logo). Anything else needs a member or
 * operator session. Unknown and forbidden look the same to the caller.
 */
export async function readImage(query: Q, imageId: string, variant: "detail" | "thumb", userId: string | null): Promise<StoredImage | null> {
  const row = await one<{ business_id: string; mime: string; bytes: Uint8Array; thumb_mime: string | null; thumb_bytes: Uint8Array | null; public: boolean }>(
    query,
    `select i.business_id, i.mime, i.bytes, i.thumb_mime, i.thumb_bytes,
            (b.status = 'live' and exists (
               select 1 from catalog_revisions r where r.id = b.published_revision_id and r.business_id = b.id and i.id = any(r.image_ids))) as public
       from images i join businesses b on b.id = i.business_id
      where i.id = $1`,
    [imageId],
  );
  if (!row) return null;
  if (!row.public) {
    if (!userId) return null;
    const allowed = await one<{ ok: boolean }>(
      query,
      `select true as ok where exists (select 1 from business_memberships where business_id = $1 and user_id = $2)
          or exists (select 1 from platform_roles where user_id = $2 and role = 'operator')`,
      [row.business_id, userId],
    );
    if (!allowed) return null;
  }
  if (variant === "thumb" && row.thumb_bytes && row.thumb_mime) return { mime: row.thumb_mime, bytes: row.thumb_bytes, businessId: row.business_id };
  return { mime: row.mime, bytes: row.bytes, businessId: row.business_id };
}

/* ---------- Inquiry intent counters ---------- */

export async function countInquiry(query: Q, businessId: string, kind: "inquiry_prepared" | "chat_opened", day: string): Promise<void> {
  await query(
    `insert into inquiry_events (business_id, day, kind, count) values ($1, $2, $3, 1)
     on conflict (business_id, day, kind) do update set count = inquiry_events.count + 1`,
    [businessId, day, kind],
  );
}
