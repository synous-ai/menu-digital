/**
 * Shared helpers for the Eleva console scripts: argument parsing, reading an
 * import file plus its profile, and loading photos from an assets folder
 * without ever following absolute paths, "..", or links out of that folder.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describeImport, parseImportDocument, safeRelativePath, type ImportDocument } from "../../src/eleva/import/contract";
import { parseProfile, type ImportProfile } from "../../src/eleva/import/profile";
import { IMAGE_LIMITS, ImageRejected, processImage, type ProcessedImage } from "../../src/eleva/images";
import type { Db } from "../../src/eleva/db/types";
import type { ScriptDb } from "../_db";
import { fail } from "../_db";

export function parseArgs(argv: string[]): Map<string, string | true> {
  const args = new Map<string, string | true>();
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) fail(`Argumento inesperado: ${token}`);
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      args.set(key, next);
      i++;
    } else args.set(key, true);
  }
  return args;
}

export function text(args: Map<string, string | true>, key: string): string | undefined {
  const value = args.get(key);
  if (value === true) fail(`--${key} necesita un valor.`);
  return value;
}

function readJson(file: string): { raw: unknown; sha256: string } {
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(file);
  } catch {
    fail(`No se pudo leer ${file}.`);
  }
  if (bytes.length > 5 * 1024 * 1024) fail(`${file} supera 5 MB.`);
  try {
    return { raw: JSON.parse(bytes.toString("utf8")), sha256: createHash("sha256").update(bytes).digest("hex") };
  } catch {
    fail(`${file} no es un JSON válido.`);
  }
}

export type LoadedKit = { doc: ImportDocument; profile: ImportProfile | null; sha256: string; warnings: string[] };

export function loadImportFiles(input: string, profileFile: string | undefined): LoadedKit {
  const { raw, sha256 } = readJson(input);
  const parsed = parseImportDocument(raw);
  if (!parsed.ok) fail(`El archivo no pasa la validación:\n  - ${parsed.problems.join("\n  - ")}`);
  let profile: ImportProfile | null = null;
  if (profileFile) {
    const checked = parseProfile(readJson(profileFile).raw, new Set(parsed.doc.items.map((item) => item.externalId)));
    if (!checked.ok) fail(`El perfil no pasa la validación:\n  - ${checked.problems.join("\n  - ")}`);
    profile = checked.profile;
  }
  return { doc: parsed.doc, profile, sha256, warnings: parsed.warnings };
}

/**
 * Reads every photo the document names, only from inside `assetsDir`.
 * A missing or rejected photo is reported and skipped: the product is imported without it.
 */
export async function loadImages(doc: ImportDocument, assetsDir: string | undefined): Promise<{ images: Map<string, ProcessedImage>; skipped: string[] }> {
  const images = new Map<string, ProcessedImage>();
  const skipped: string[] = [];
  const wanted = [doc.logoPath, ...doc.items.map((item) => item.imagePath)].filter((p): p is string => !!p);
  if (!assetsDir) return { images, skipped: [...new Set(wanted)].map((p) => `${p} (sin --assets)`) };
  let root: string;
  try {
    root = fs.realpathSync(path.resolve(assetsDir));
  } catch {
    fail(`No existe la carpeta de fotos ${assetsDir}.`);
  }
  for (const relative of new Set(wanted)) {
    const safe = safeRelativePath(relative);
    if (!safe) {
      skipped.push(`${relative} (ruta no permitida)`);
      continue;
    }
    let real: string;
    try {
      real = fs.realpathSync(path.join(root, ...safe.split("/")));
    } catch {
      skipped.push(`${safe} (no existe)`);
      continue;
    }
    // realpath resolves links: the final file must still live inside the assets folder.
    if (!real.startsWith(root + path.sep)) {
      skipped.push(`${safe} (sale de la carpeta de fotos)`);
      continue;
    }
    const stat = fs.statSync(real);
    if (!stat.isFile() || stat.size > IMAGE_LIMITS.maxBytes) {
      skipped.push(`${safe} (no es un archivo o supera ${IMAGE_LIMITS.maxBytes / 1024 / 1024} MB)`);
      continue;
    }
    try {
      images.set(relative, await processImage(fs.readFileSync(real)));
    } catch (error) {
      skipped.push(`${safe} (${error instanceof ImageRejected ? error.message : "no se pudo procesar"})`);
    }
  }
  return { images, skipped };
}

export function summary(doc: ImportDocument) {
  return describeImport(doc);
}

export function asDb(db: ScriptDb): Db {
  return { query: db.query, transaction: (fn) => db.transaction(fn) };
}
