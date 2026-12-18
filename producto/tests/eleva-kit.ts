/** Loads the Eleva kit data (../datos by default, or ELEVA_DATA_DIR) for tests. */
import fs from "node:fs";
import path from "node:path";
import { parseImportDocument, type ImportDocument } from "../src/eleva/import/contract";
import { parseProfile, type ImportProfile } from "../src/eleva/import/profile";

export const KIT_DIR = path.resolve(process.env.ELEVA_DATA_DIR ?? path.join(process.cwd(), "..", "datos"));

type Loaded = { raw: unknown; doc: ImportDocument; profile: ImportProfile };

function load(catalog: string, profileFile: string): Loaded {
  const raw = JSON.parse(fs.readFileSync(path.join(KIT_DIR, catalog), "utf8"));
  const parsed = parseImportDocument(raw);
  if (!parsed.ok) throw new Error(`${catalog}: ${parsed.problems.join(" | ")}`);
  const profileRaw = JSON.parse(fs.readFileSync(path.join(KIT_DIR, profileFile), "utf8"));
  const profile = parseProfile(profileRaw, new Set(parsed.doc.items.map((item) => item.externalId)));
  if (!profile.ok) throw new Error(`${profileFile}: ${profile.problems.join(" | ")}`);
  return { raw, doc: parsed.doc, profile: profile.profile };
}

export function loadKit() {
  return {
    etiopia: load("etiopia.normalizado.json", "etiopia.perfil.json"),
    obrador: load("negocio-prueba.json", "negocio-prueba.perfil.json"),
  };
}
