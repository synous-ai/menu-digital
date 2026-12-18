/**
 * Grants or removes the platform "operator" role for an EXISTING account.
 * Operators are never created by public sign-up: whoever runs this command
 * already has access to the server and the database, which is the prior
 * authorization the spec requires. The account must exist (created through an
 * invitation or the dev seed) so its identity was established first.
 *
 *   npm run eleva:operador -- --email persona@dominio --otorgar
 *   npm run eleva:operador -- --email persona@dominio --quitar
 */
import { audit, one } from "../../src/eleva/db/types";
import { fail, openDatabase } from "../_db";
import { parseArgs, text } from "./_kit";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const email = text(args, "email")?.trim().toLowerCase();
  const grant = args.get("otorgar") === true;
  const revoke = args.get("quitar") === true;
  if (!email || grant === revoke) fail("Uso: npm run eleva:operador -- --email <correo> (--otorgar | --quitar)");

  const db = await openDatabase();
  try {
    const user = await one<{ id: string }>(db.query, "select id from users where email = $1", [email]);
    if (!user) fail(`No existe una cuenta con ${email}. Primero tiene que aceptar su invitación.`);
    if (grant) {
      await db.query(
        "insert into platform_roles (user_id, role, granted_by) values ($1, 'operator', 'cli:eleva:operador') on conflict (user_id) do update set role = 'operator', granted_at = now()",
        [user.id],
      );
    } else {
      await db.query("delete from platform_roles where user_id = $1", [user.id]);
      // Drop open sessions so the removed role stops working right away.
      await db.query("delete from sessions where user_id = $1", [user.id]);
    }
    await audit(db.query, { businessId: null, actorId: null, actorLabel: "cli:eleva:operador", action: grant ? "operator_granted" : "operator_revoked", objectType: "user", objectId: user.id });
    console.log(`\n  ${email}: ${grant ? "ahora es operadora" : "ya no es operadora"} (${db.label}).\n`);
  } finally {
    await db.close();
  }
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
