/**
 * Imports (or re-imports) one business catalog into the database.
 *
 *   npm run eleva:importar -- --business etiopia-pinamar --input ../datos/etiopia.normalizado.json
 *        [--perfil ../datos/etiopia.perfil.json] [--assets ../demo] [--source kit] [--dry-run] [--publicar]
 *
 * --publicar publishes the imported draft as the sample revision when it changed (never for a live business).
 *
 * --dry-run runs the whole import inside a transaction and rolls it back, so the
 * report is exactly what a real run would do. Products are never deleted; a
 * field the owner edited in the panel is kept and listed as a conflict.
 */
import { loadPublished, publishRevision } from "../../src/eleva/db/catalog-repo";
import { runImport } from "../../src/eleva/db/importer";
import { fail, openDatabase } from "../_db";
import { asDb, loadImages, loadImportFiles, parseArgs, summary, text } from "./_kit";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const slug = text(args, "business");
  const input = text(args, "input");
  if (!slug || !input) fail("Uso: npm run eleva:importar -- --business <slug> --input <archivo.json> [--perfil <perfil.json>] [--assets <carpeta>] [--source kit] [--dry-run]");
  const dryRun = args.get("dry-run") === true;
  const source = text(args, "source") ?? "kit";
  if (!/^[a-z0-9-]{2,32}$/.test(source)) fail("--source admite minúsculas, números y guiones.");

  const kit = loadImportFiles(input, text(args, "perfil"));
  if (kit.doc.slug !== slug) fail(`El archivo es de «${kit.doc.slug}» y pediste importar «${slug}». Revisá --business.`);
  const counts = summary(kit.doc);
  const { images, skipped } = await loadImages(kit.doc, text(args, "assets"));

  const db = await openDatabase({ create: true });
  try {
    const report = await runImport(asDb(db), { slug, source, doc: kit.doc, profile: kit.profile, images, actor: "cli:eleva:importar", dryRun });
    if (!dryRun) {
      await db.query(
        "insert into import_runs (business_id, source, file_sha256, dry_run, summary, actor) values ($1, $2, $3, false, $4, 'cli:eleva:importar')",
        [report.business.id, source, kit.sha256, JSON.stringify({ ...report, counts, skipped })],
      );
    }
    console.log(`\n  ${dryRun ? "SIMULACIÓN (no se guardó nada)" : "Importación aplicada"} en ${db.label}`);
    console.log(`  Negocio: ${slug}${report.business.created ? " (nuevo, en estado muestra)" : ""}`);
    console.log(`  Archivo: ${counts.rows} filas, ${counts.fixed} con precio, ${counts.quote} a consultar, ${counts.withPhoto} con foto, ${counts.cards} tarjetas`);
    console.log(`  Productos: ${report.created.length} nuevos, ${report.updated.length} actualizados, ${report.unchanged.length} sin cambios`);
    console.log(`  Fotos: ${report.photos.files} referencias, ${report.photos.distinct} distintas, ${report.photos.newRows} nuevas, ${report.photos.reused} reutilizadas`);
    for (const warning of kit.warnings) console.log(`  Aviso: ${warning}`);
    for (const item of skipped) console.log(`  Foto omitida: ${item}`);
    for (const c of report.conflicts) console.log(`  Conflicto (se conserva lo editado): ${c.externalId} · ${c.field}`);
    for (const r of report.reconcile) console.log(`  Posible renombre, revisar a mano: ${r.externalId} ↔ ${r.candidate}`);
    for (const m of report.missing) console.log(`  Ya no figura en el archivo (no se borra): ${m}`);
    if (!dryRun && args.get("publicar") === true) {
      const published = await loadPublished(db.query, slug);
      const status = (await db.query<{ status: string }>("select status from businesses where id = $1", [report.business.id]))[0]?.status;
      if (status === "live") console.log("  No se publica: el negocio está en línea; publicá desde el panel.");
      else if (published && published.publishedDraftVersion === published.draftVersion) console.log("  La muestra publicada ya está al día.");
      else {
        const result = await db.transaction((q) => publishRevision(q, report.business.id, null));
        console.log(result.ok ? `  Muestra publicada (revisión ${result.number}).` : `  No se publicó (${result.reason}).`);
      }
    }
    console.log("");
  } finally {
    await db.close();
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
