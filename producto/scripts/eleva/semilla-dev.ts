/**
 * Development seed for the pilot: two businesses, two owners and one operator,
 * all on the LOCAL database (PGlite under DATA_DIR). Safe to run again.
 *
 *   npm run eleva:semilla            create what is missing, re-import both catalogs
 *   npm run eleva:semilla -- --nuevas-claves   also rotate the three test passwords
 *
 * Passwords are random and written only to <DATA_DIR>/eleva-cuentas-dev.txt,
 * which lives in the git-ignored data folder. They are never printed. The
 * script refuses to run against DATABASE_URL or with NODE_ENV=production.
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadPublished, publishRevision } from "../../src/eleva/db/catalog-repo";
import { runImport } from "../../src/eleva/db/importer";
import { audit, one } from "../../src/eleva/db/types";
import { hashPassword } from "../../src/lib/password";
import { fail, openDatabase } from "../_db";
import { asDb, loadImages, loadImportFiles, parseArgs } from "./_kit";

const ACCOUNTS = [
  { email: "cielo@eleva.local", label: "Operadora (ve todos los negocios)", platformRole: "operator" as const },
  { email: "prueba-etiopia@eleva.local", label: "Titular de prueba de Etiopía", owns: "etiopia-pinamar" },
  { email: "prueba-obrador@eleva.local", label: "Titular de prueba del obrador sintético", owns: "obrador-prueba" },
];

const CATALOGS = [
  { slug: "etiopia-pinamar", input: "etiopia.normalizado.json", profile: "etiopia.perfil.json", assets: true },
  { slug: "obrador-prueba", input: "negocio-prueba.json", profile: "negocio-prueba.perfil.json", assets: false },
];

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (process.env.DATABASE_URL) fail("La semilla de desarrollo solo corre sobre la base local. Quitá DATABASE_URL.");
  if (process.env.NODE_ENV === "production") fail("La semilla de desarrollo no corre con NODE_ENV=production.");
  const rotate = args.get("nuevas-claves") === true;
  const dataDir = path.resolve(process.env.ELEVA_DATA_DIR ?? path.join(process.cwd(), "..", "datos"));
  const demoDir = path.resolve(process.env.ELEVA_ASSETS_DIR ?? path.join(process.cwd(), "..", "demo"));

  const kits = [];
  for (const catalog of CATALOGS) {
    const kit = loadImportFiles(path.join(dataDir, catalog.input), path.join(dataDir, catalog.profile));
    const { images, skipped } = await loadImages(kit.doc, catalog.assets ? demoDir : undefined);
    if (catalog.assets && skipped.length) fail(`Faltan fotos del kit:\n  - ${skipped.join("\n  - ")}`);
    kits.push({ catalog, kit, images });
  }

  const db = await openDatabase({ create: true });
  if (!db.dataDir) fail("La semilla de desarrollo solo corre sobre la base local.");
  const credentials: string[] = [];
  try {
    const appDb = asDb(db);
    for (const { catalog, kit, images } of kits) {
      const report = await runImport(appDb, { slug: catalog.slug, source: "kit", doc: kit.doc, profile: kit.profile, images, actor: "cli:eleva:semilla", dryRun: false });
      await db.query(
        "insert into import_runs (business_id, source, file_sha256, dry_run, summary, actor) values ($1, 'kit', $2, false, $3, 'cli:eleva:semilla')",
        [report.business.id, kit.sha256, JSON.stringify(report)],
      );
      console.log(`  ${catalog.slug}: ${report.created.length} nuevos, ${report.updated.length} actualizados, ${report.conflicts.length} conflictos`);
    }

    const userIds = new Map<string, string>();
    for (const account of ACCOUNTS) {
      const existing = await one<{ id: string }>(db.query, "select id from users where email = $1", [account.email]);
      let id = existing?.id;
      if (!id || rotate) {
        const password = randomBytes(12).toString("base64url");
        const hash = await hashPassword(password);
        if (id) await db.query("update users set password_hash = $2 where id = $1", [id, hash]);
        else id = (await db.query<{ id: string }>("insert into users (email, password_hash) values ($1, $2) returning id", [account.email, hash]))[0].id;
        if (id) await db.query("delete from sessions where user_id = $1", [id]);
        credentials.push(`${account.label}\n  correo: ${account.email}\n  clave:  ${password}`);
      }
      userIds.set(account.email, id!);
      if (account.platformRole) {
        await db.query(
          "insert into platform_roles (user_id, role, granted_by) values ($1, $2, 'cli:eleva:semilla') on conflict (user_id) do update set role = excluded.role",
          [id, account.platformRole],
        );
      }
      if (account.owns) {
        const business = await one<{ id: string }>(db.query, "select id from businesses where slug = $1", [account.owns]);
        if (!business) fail(`No se encontró ${account.owns}.`);
        const owner = await one<{ user_id: string }>(db.query, "select user_id from business_memberships where business_id = $1 and role = 'owner'", [business.id]);
        if (owner && owner.user_id !== id) {
          console.log(`  ${account.owns} ya tiene otra titular; no se cambia.`);
        } else if (!owner) {
          await db.query("insert into business_memberships (business_id, user_id, role) values ($1, $2, 'owner')", [business.id, id]);
          await db.query("update businesses set owner_id = $2 where id = $1 and owner_id is null", [business.id, id]);
          await audit(db.query, { businessId: business.id, actorId: null, actorLabel: "cli:eleva:semilla", action: "membership_granted", objectType: "user", objectId: id, detail: { role: "owner" } });
        }
      }
    }

    // Publish the imported draft as the sample revision when it changed.
    const operatorId = userIds.get(ACCOUNTS[0].email) ?? null;
    for (const { catalog } of kits) {
      const published = await loadPublished(db.query, catalog.slug);
      if (published && published.publishedDraftVersion === published.draftVersion) continue;
      const business = await one<{ id: string; status: string }>(db.query, "select id, status from businesses where slug = $1", [catalog.slug]);
      if (!business || business.status === "live") continue;
      const result = await db.transaction((q) => publishRevision(q, business.id, operatorId));
      console.log(`  ${catalog.slug}: ${result.ok ? `muestra publicada (revisión ${result.number})` : `no se publicó (${result.reason})`}`);
    }
  } finally {
    await db.close();
  }

  if (credentials.length) {
    const file = path.join(db.dataDir, "eleva-cuentas-dev.txt");
    const header = `Cuentas de PRUEBA de Eleva Cartas (solo para la base local). Generado ${new Date().toISOString()}.\nNo compartir ni copiar a otro entorno.\n\n`;
    fs.writeFileSync(file, header + credentials.join("\n\n") + "\n", { mode: 0o600 });
    console.log(`\n  Claves nuevas guardadas en ${file} (la carpeta data no va a Git).\n`);
  } else {
    console.log("\n  Las cuentas ya existían: se mantienen sus claves. Usá --nuevas-claves para rotarlas.\n");
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
