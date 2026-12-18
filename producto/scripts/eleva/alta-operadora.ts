/**
 * First access for a platform operator on a real database (or the local one).
 * Creates the account if needed, grants the "operator" role and prints a
 * single-use link, valid for 24 hours, where the person chooses their own
 * password. No password is ever generated, printed or stored in clear text.
 *
 *   npm run eleva:alta-operadora -- --email persona@dominio --url https://app.dominio
 *
 * --url defaults to APP_URL. Whoever runs this has access to the server and the
 * database: that is the prior authorization required to grant the role.
 */
import { createHash, randomBytes } from "node:crypto";
import { audit, one } from "../../src/eleva/db/types";
import { hashPassword } from "../../src/lib/password";
import { fail, openDatabase } from "../_db";
import { parseArgs, text } from "./_kit";

const LINK_HOURS = 24;

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const email = text(args, "email")?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    fail("Uso: npm run eleva:alta-operadora -- --email <correo> [--url https://tu-app]");
  }
  const base = (text(args, "url") ?? process.env.APP_URL ?? "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s/]+/.test(base)) fail("Falta la dirección de la app: pasá --url https://… o definí APP_URL.");

  const db = await openDatabase({ create: true });
  try {
    const token = randomBytes(32).toString("base64url");
    const created = await db.transaction(async (q) => {
      let user = await one<{ id: string }>(q, "select id from users where email = $1", [email]);
      const isNew = !user;
      if (!user) {
        // Unknown random password: the account only becomes usable through the link below.
        const unusable = await hashPassword(randomBytes(32).toString("base64url"));
        user = (await q<{ id: string }>("insert into users (email, password_hash) values ($1, $2) returning id", [email, unusable]))[0];
      }
      await q(
        "insert into platform_roles (user_id, role, granted_by) values ($1, 'operator', 'cli:eleva:alta-operadora') on conflict (user_id) do update set role = 'operator', granted_at = now()",
        [user.id],
      );
      await q("delete from password_resets where user_id = $1", [user.id]);
      await q(
        `insert into password_resets (token_hash, user_id, expires_at) values ($1, $2, now() + interval '${LINK_HOURS} hours')`,
        [createHash("sha256").update(token).digest("hex"), user.id],
      );
      await audit(q, { businessId: null, actorId: null, actorLabel: "cli:eleva:alta-operadora", action: "operator_granted", objectType: "user", objectId: user.id });
      return isNew;
    });
    console.log(`\n  ${email}: ${created ? "cuenta creada" : "cuenta existente"} con rol de operadora (${db.label}).`);
    console.log(`  Enlace para elegir la contraseña (un solo uso, vence en ${LINK_HOURS} h):\n\n  ${base}/restablecer/${token}\n`);
    console.log("  Mandáselo solo a esa persona por un canal privado.\n");
  } finally {
    await db.close();
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
