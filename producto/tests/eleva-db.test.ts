/**
 * Phase 2 integration tests on a real PostgreSQL (PGlite): migrations,
 * idempotent import, owner/source conflicts, tenant isolation, optimistic
 * concurrency, publication and persistence across a restart.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { computeQuote } from "../src/eleva/domain/quote";
import { accessBySlug, can, listAccessible } from "../src/eleva/db/access";
import { buildDraftSnapshot, loadPublished, publishRevision, readImage, updateProduct } from "../src/eleva/db/catalog-repo";
import { runImport, type ImportReport } from "../src/eleva/db/importer";
import { MIGRATIONS, runMigrations } from "../src/eleva/db/migrations";
import type { Db, Q } from "../src/eleva/db/types";
import { processImage, type ProcessedImage } from "../src/eleva/images";
import { SCHEMA_SQL } from "../src/lib/schema";
import { KIT_DIR, loadKit } from "./eleva-kit";

const kit = loadKit();
const DEMO_DIR = path.resolve(KIT_DIR, "..", "demo");
const SOURCE = "kit";

async function openDb(dataDir?: string): Promise<{ db: Db; pg: PGlite }> {
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  await pg.waitReady;
  await pg.exec(SCHEMA_SQL);
  const query: Q = async (text, params) => (await pg.query(text, params as unknown[])).rows as any[];
  await runMigrations(async (sql) => void (await pg.exec(sql)), query);
  return {
    pg,
    db: { query, transaction: (fn) => pg.transaction((tx) => fn(async (text, params) => (await tx.query(text, params as unknown[])).rows as any[])) },
  };
}

let etiopiaImages: Map<string, ProcessedImage>;
before(async () => {
  etiopiaImages = new Map();
  const paths = [kit.etiopia.doc.logoPath, ...kit.etiopia.doc.items.map((item) => item.imagePath)].filter((p): p is string => !!p);
  for (const rel of new Set(paths)) etiopiaImages.set(rel, await processImage(fs.readFileSync(path.join(DEMO_DIR, rel))));
});

async function user(db: Db, email: string): Promise<string> {
  const [row] = await db.query<{ id: string }>("insert into users (email, password_hash) values ($1, 'x') returning id", [email]);
  return row.id;
}

async function importEtiopia(db: Db, dryRun = false): Promise<ImportReport> {
  return runImport(db, { slug: "etiopia-pinamar", source: SOURCE, doc: kit.etiopia.doc, profile: kit.etiopia.profile, images: etiopiaImages, actor: "test", dryRun });
}
async function importObrador(db: Db): Promise<ImportReport> {
  return runImport(db, { slug: "obrador-prueba", source: SOURCE, doc: kit.obrador.doc, profile: kit.obrador.profile, images: new Map(), actor: "test", dryRun: false });
}
const productId = async (db: Db, slug: string, externalId: string) =>
  (await db.query<{ id: string; version: number }>(
    "select p.id, p.version from products p join businesses b on b.id = p.business_id where b.slug = $1 and p.external_id = $2",
    [slug, externalId],
  ))[0];

const open: PGlite[] = [];
after(async () => {
  for (const pg of open) await pg.close().catch(() => {});
});

test("migraciones: base vacía, datos previos de Comanda y segunda ejecución sin cambios", async () => {
  const pg = new PGlite();
  open.push(pg);
  await pg.exec(SCHEMA_SQL);
  const query: Q = async (text, params) => (await pg.query(text, params as unknown[])).rows as any[];
  const [owner] = await query<{ id: string }>("insert into users (email, password_hash) values ('dueno@comanda.test','x') returning id");
  const [biz] = await query<{ id: string }>("insert into businesses (owner_id, name, slug) values ($1, 'Viejo', 'viejo') returning id", [owner.id]);
  const [cat] = await query<{ id: string }>("insert into categories (business_id, name) values ($1, 'Todo') returning id", [biz.id]);
  await query("insert into products (business_id, category_id, name, price_cents) values ($1, $2, 'Gratis', 0), ($1, $2, 'Café', 150000)", [biz.id, cat.id]);

  const applied = await runMigrations(async (sql) => void (await pg.exec(sql)), query);
  assert.deepEqual(applied, MIGRATIONS.map((m) => m.id));
  assert.deepEqual(await runMigrations(async (sql) => void (await pg.exec(sql)), query), []);

  const [membership] = await query<{ role: string }>("select role from business_memberships where business_id = $1 and user_id = $2", [biz.id, owner.id]);
  assert.equal(membership.role, "owner");
  const prices = await query<{ name: string; price_mode: string; price_cents: number | null; review: string[] }>("select name, price_mode, price_cents, review from products order by name");
  assert.deepEqual(prices.map((p) => [p.name, p.price_mode, p.price_cents === null ? null : Number(p.price_cents)]), [["Café", "fixed", 150000], ["Gratis", "quote", null]]);
  assert.deepEqual(prices[1].review, ["legacy_zero_price"]);
  const [status] = await query<{ status: string }>("select status from businesses where id = $1", [biz.id]);
  assert.equal(status.status, "draft");

  // A user leaving never deletes the menu; a second business for the same user is allowed.
  await query("insert into businesses (owner_id, name, slug) values ($1, 'Otro', 'otro')", [owner.id]);
  await query("delete from users where id = $1", [owner.id]);
  assert.equal((await query("select 1 from businesses where id = $1", [biz.id])).length, 1);
  await assert.rejects(query("insert into products (business_id, category_id, name, price_mode, price_cents) values ($1, $2, 'X', 'fixed', null)", [biz.id, cat.id]));
  await assert.rejects(query("insert into products (business_id, category_id, name, price_mode, price_cents) values ($1, $2, 'X', 'quote', 100)", [biz.id, cat.id]));
});

test("fase 2 · dos importaciones idénticas: 53 referencias y las mismas fotos sin duplicar", async () => {
  const { db, pg } = await openDb();
  open.push(pg);
  const dry = await importEtiopia(db, true);
  assert.equal(dry.created.length, 53);
  assert.equal((await db.query("select 1 from businesses")).length, 0, "el dry-run no escribe");

  const first = await importEtiopia(db);
  assert.equal(first.created.length, 53);
  assert.equal(first.photos.files, 54); // 53 product photos + logo
  assert.equal(first.photos.distinct, 50); // 49 distinct product photos + logo
  const productPhotos = new Set(kit.etiopia.doc.items.map((item) => etiopiaImages.get(item.imagePath!)!.sourceSha256));
  assert.equal(productPhotos.size, 49);

  const draftBefore = (await db.query<{ v: number }>("select draft_version as v from businesses where slug = $1", ["etiopia-pinamar"]))[0].v;
  const second = await importEtiopia(db);
  const draftAfter = (await db.query<{ v: number }>("select draft_version as v from businesses where slug = $1", ["etiopia-pinamar"]))[0].v;
  assert.equal(draftAfter, draftBefore, "an import without changes must not open a new draft version");
  assert.deepEqual([second.created.length, second.updated.length, second.unchanged.length, second.conflicts.length], [0, 0, 53, 0]);
  const [counts] = await db.query<{ products: number; images: number }>(
    "select (select count(*)::int from products) as products, (select count(*)::int from images) as images",
  );
  assert.deepEqual(counts, { products: 53, images: 50 });

  // Re-importing without the photos folder must keep every current photo.
  const withPhoto = async () => (await db.query<{ n: number }>("select count(*)::int as n from products where image_id is not null"))[0].n;
  const photosBefore = await withPhoto();
  const noAssets = await runImport(db, { slug: "etiopia-pinamar", source: SOURCE, doc: kit.etiopia.doc, profile: kit.etiopia.profile, images: new Map(), actor: "test", dryRun: false });
  assert.equal(noAssets.updated.length, 0);
  assert.equal(await withPhoto(), photosBefore);

  const snapshot = (await buildDraftSnapshot(db.query, first.business.id))!;
  assert.equal(snapshot.status, "demo");
  assert.equal(snapshot.products.filter((p) => p.priceMode === "quote").length, 5);
  assert.equal(snapshot.products.filter((p) => p.byRequest).length, 9);
  assert.equal(snapshot.categories.length, 9);
  assert.equal(snapshot.products.filter((p) => p.options.length).length, 4);
  assert.equal(snapshot.featured[0].productId, snapshot.products.find((p) => p.title.startsWith("Cheesecake") && p.category === "Tortas")!.id);
  assert.equal(snapshot.products.sort((a, b) => a.position - b.position)[0].title, "Pavlova");
});

test("fase 2 · precio cambiado por la dueña y ZIP anterior: conflicto visible, se conserva el cambio manual", async () => {
  const { db, pg } = await openDb();
  open.push(pg);
  const owner = await user(db, "duena@etiopia.test");
  const report = await importEtiopia(db);
  await db.query("insert into business_memberships (business_id, user_id, role) values ($1, $2, 'owner')", [report.business.id, owner]);
  const pavlova = await productId(db, "etiopia-pinamar", "pavlova");
  const edit = await updateProduct(db.query, report.business.id, pavlova.id, pavlova.version, { priceMode: "fixed", priceCents: 5_800_000 }, owner);
  assert.ok(edit.ok);

  const again = await importEtiopia(db);
  assert.deepEqual(again.conflicts, [{ externalId: "pavlova", field: "price", current: { mode: "fixed", cents: 5_800_000 }, incoming: { mode: "fixed", cents: 5_700_000 } }]);
  const [row] = await db.query<{ price_cents: number }>("select price_cents from products where id = $1", [pavlova.id]);
  assert.equal(Number(row.price_cents), 5_800_000);
  assert.deepEqual(again.missing, []);
});

test("fase 2 · dos dueños y un operador: aislamiento de datos, imágenes y acciones", async () => {
  const { db, pg } = await openDb();
  open.push(pg);
  const a = await importEtiopia(db);
  const b = await importObrador(db);
  const ownerA = await user(db, "a@etiopia.test");
  const ownerB = await user(db, "b@obrador.test");
  const operator = await user(db, "cielo@eleva.test");
  await db.query("insert into business_memberships (business_id, user_id, role) values ($1, $2, 'owner'), ($3, $4, 'owner')", [a.business.id, ownerA, b.business.id, ownerB]);
  await db.query("insert into platform_roles (user_id, role) values ($1, 'operator')", [operator]);

  // Same source key and external id in both businesses: two independent rows.
  const chocoA = await productId(db, "etiopia-pinamar", "chocotorta");
  const chocoB = await productId(db, "obrador-prueba", "chocotorta");
  assert.notEqual(chocoA.id, chocoB.id);

  assert.equal(await accessBySlug(db.query, ownerA, "obrador-prueba"), null);
  assert.equal(await accessBySlug(db.query, ownerB, "etiopia-pinamar"), null);
  assert.ok(can(await accessBySlug(db.query, operator, "etiopia-pinamar"), "publish"));
  assert.ok(can(await accessBySlug(db.query, operator, "obrador-prueba"), "edit_catalog"));
  assert.deepEqual((await listAccessible(db.query, ownerA)).map((row) => row.slug), ["etiopia-pinamar"]);
  assert.equal((await listAccessible(db.query, operator)).length, 2);

  // Writes are scoped by business_id: B's id in A's scope does nothing.
  const crossed = await updateProduct(db.query, a.business.id, chocoB.id, chocoB.version, { priceMode: "fixed", priceCents: 1 }, ownerA);
  assert.equal(crossed.ok, false);
  const edit = await updateProduct(db.query, a.business.id, chocoA.id, chocoA.version, { priceMode: "fixed", priceCents: 4_900_000, available: false }, ownerA);
  assert.ok(edit.ok);
  const [bRow] = await db.query<{ price_cents: number; is_available: boolean; name: string }>("select price_cents, is_available, name from products where id = $1", [chocoB.id]);
  assert.deepEqual([Number(bRow.price_cents), bRow.is_available, bRow.name], [3_150_000, true, "Chocotorta prueba"]);

  // An image of A cannot be attached to a product of B, even with raw SQL.
  const [imageA] = await db.query<{ image_id: string }>("select image_id from products where id = $1", [chocoA.id]);
  await assert.rejects(db.query("update products set image_id = $1 where id = $2", [imageA.image_id, chocoB.id]));

  // Images of a demo business: only members of that business or the operator.
  assert.equal(await readImage(db.query, imageA.image_id, "thumb", null), null);
  assert.equal(await readImage(db.query, imageA.image_id, "thumb", ownerB), null);
  assert.ok(await readImage(db.query, imageA.image_id, "thumb", ownerA));
  assert.ok(await readImage(db.query, imageA.image_id, "detail", operator));

  // B's draft never shows A's data.
  const draftB = (await buildDraftSnapshot(db.query, b.business.id))!;
  assert.equal(draftB.products.length, 5);
  assert.ok(draftB.products.every((p) => p.image === null));
  assert.equal(draftB.theme.tokens.ink, "#3a1c26");
  assert.equal(draftB.profile.address, "");
  assert.equal(draftB.discount, null);
  assert.ok(!JSON.stringify(draftB).includes("Etiop"));
});

test("fase 2 · cambios simultáneos: gana el primero y el segundo recibe conflicto", async () => {
  const { db, pg } = await openDb();
  open.push(pg);
  const report = await importEtiopia(db);
  const editorA = await user(db, "a@etiopia.test");
  const editorB = await user(db, "b@etiopia.test");
  const pavlova = await productId(db, "etiopia-pinamar", "pavlova");
  const first = await updateProduct(db.query, report.business.id, pavlova.id, pavlova.version, { priceMode: "fixed", priceCents: 5_900_000 }, editorA);
  const second = await updateProduct(db.query, report.business.id, pavlova.id, pavlova.version, { title: "Pavlova grande" }, editorB);
  assert.ok(first.ok);
  assert.equal(second.ok, false);
  assert.ok(!second.ok && second.reason === "conflict" && second.currentVersion === pavlova.version + 1);
  const [row] = await db.query<{ name: string; price_cents: number }>("select name, price_cents from products where id = $1", [pavlova.id]);
  assert.deepEqual([row.name, Number(row.price_cents)], ["Pavlova", 5_900_000]);
});

test("fase 2 · guardar precio, foto y pausa, reiniciar, publicar y ver desde otro dispositivo", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eleva-pg-"));
  let { db, pg } = await openDb(dir);
  const report = await importEtiopia(db);
  await importObrador(db);
  const owner = await user(db, "duena@etiopia.test");
  await db.query("insert into business_memberships (business_id, user_id, role) values ($1, $2, 'owner')", [report.business.id, owner]);
  assert.ok((await publishRevision(db.query, report.business.id, owner)).ok);
  const before = (await loadPublished(db.query, "etiopia-pinamar"))!;
  const cartLine = { productId: (await productId(db, "etiopia-pinamar", "torta-rogel")).id, quantity: 1, choiceIds: [] };
  assert.equal(computeQuote(before.snapshot, [cartLine], "cash").lines.length, 1);

  const pavlova = await productId(db, "etiopia-pinamar", "pavlova");
  const [photo] = await db.query<{ image_id: string }>("select image_id from products p join businesses b on b.id = p.business_id where b.slug = 'etiopia-pinamar' and external_id = 'lemon-pie'");
  assert.ok((await updateProduct(db.query, report.business.id, pavlova.id, pavlova.version, { priceMode: "fixed", priceCents: 5_800_000, imageId: photo.image_id }, owner)).ok);
  const rogel = await productId(db, "etiopia-pinamar", "torta-rogel");
  assert.ok((await updateProduct(db.query, report.business.id, rogel.id, rogel.version, { available: false }, owner)).ok);
  // Unpublished: the public revision still has the old values.
  assert.equal((await loadPublished(db.query, "etiopia-pinamar"))!.snapshot.products.find((p) => p.id === pavlova.id)!.priceCents, 5_700_000);

  await pg.close();
  ({ db, pg } = await openDb(dir));
  open.push(pg);
  assert.ok((await publishRevision(db.query, report.business.id, owner)).ok);
  const after = (await loadPublished(db.query, "etiopia-pinamar"))!;
  const published = after.snapshot.products.find((p) => p.id === pavlova.id)!;
  assert.equal(published.priceCents, 5_800_000);
  assert.equal(published.image?.src, `/img/${photo.image_id}`);
  assert.equal(after.revision, 2);
  assert.notEqual(after.snapshot.version, before.snapshot.version);
  // A cart line that was fine before is now reviewed: the product is paused.
  const review = computeQuote(after.snapshot, [cartLine], "cash");
  assert.equal(review.lines.length, 0);
  assert.match(review.issues[0].message, /pausado/);
  // The other business is untouched and unpublished.
  assert.equal(await loadPublished(db.query, "obrador-prueba"), null);
  const [chocoB] = await db.query<{ price_cents: number }>("select price_cents from products p join businesses b on b.id = p.business_id where b.slug = 'obrador-prueba' and external_id = 'chocotorta'");
  assert.equal(Number(chocoB.price_cents), 3_150_000);
  // Revisions are immutable.
  await assert.rejects(db.query("update catalog_revisions set number = 99"));
});

test("publicación en vivo exige titular; imágenes públicas solo de la revisión publicada", async () => {
  const { db, pg } = await openDb();
  open.push(pg);
  const report = await importEtiopia(db);
  await db.query("update businesses set status = 'live' where id = $1", [report.business.id]);
  assert.deepEqual(await publishRevision(db.query, report.business.id, null), { ok: false, reason: "owner_required" });
  const owner = await user(db, "duena@etiopia.test");
  await db.query("insert into business_memberships (business_id, user_id, role) values ($1, $2, 'owner')", [report.business.id, owner]);
  assert.ok((await publishRevision(db.query, report.business.id, owner)).ok);
  const [img] = await db.query<{ image_id: string }>("select image_id from products where external_id = 'pavlova'");
  assert.ok(await readImage(db.query, img.image_id, "thumb", null));
  const snapshot = (await loadPublished(db.query, "etiopia-pinamar"))!.snapshot;
  assert.equal(snapshot.discount, null, "la promo de muestra no aplica en vivo sin aprobación");
  await db.query("update businesses set status = 'suspended' where id = $1", [report.business.id]);
  assert.equal(await readImage(db.query, img.image_id, "thumb", null), null);
});

test("migraciones: si otra instancia aplicó la misma migración mientras esta esperaba el bloqueo, sigue sin error", async () => {
  const pg = new PGlite();
  open.push(pg);
  await pg.exec(SCHEMA_SQL);
  const query: Q = async (text, params) => (await pg.query(text, params as unknown[])).rows as any[];
  let raced = false;
  // The "other instance" applies the first migration, then this one's attempt fails on the duplicate.
  const exec = async (sql: string) => {
    if (!raced && sql.includes("pg_advisory_xact_lock")) {
      raced = true;
      await pg.exec(sql);
      throw new Error("duplicate key value violates unique constraint");
    }
    await pg.exec(sql);
  };
  const applied = await runMigrations(exec, query);
  assert.deepEqual(applied, MIGRATIONS.slice(1).map((m) => m.id));
  const rows = await query<{ id: string }>("select id from schema_migrations order by id");
  assert.deepEqual(rows.map((r) => r.id), MIGRATIONS.map((m) => m.id).sort());

  // A migration that really fails is reported and leaves nothing half applied.
  const broken = new PGlite();
  open.push(broken);
  await broken.exec(SCHEMA_SQL);
  const brokenQuery: Q = async (text, params) => (await broken.query(text, params as unknown[])).rows as any[];
  await assert.rejects(runMigrations(async (sql) => {
    if (sql.includes("pg_advisory_xact_lock")) await broken.exec(sql.replace(/insert into schema_migrations/, "select 1/0; insert into schema_migrations"));
    else await broken.exec(sql);
  }, brokenQuery), /failed/);
  assert.deepEqual(await brokenQuery("select id from schema_migrations"), []);
  assert.equal((await brokenQuery<{ t: string | null }>("select to_regclass('platform_roles')::text as t"))[0].t, null);
});
