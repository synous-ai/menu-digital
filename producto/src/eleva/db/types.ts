/** Minimal database port used by the Eleva data layer (the app's db.ts and test PGlite both satisfy it). */
export type Q = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

export type Db = {
  query: Q;
  transaction<T>(fn: (query: Q) => Promise<T>): Promise<T>;
};

export async function one<T>(query: Q, text: string, params?: unknown[]): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows[0] ?? null;
}

export async function audit(
  query: Q,
  entry: { businessId: string | null; actorId: string | null; actorLabel?: string; action: string; objectType?: string; objectId?: string; detail?: unknown },
): Promise<void> {
  await query(
    `insert into audit_log (business_id, actor_id, actor_label, action, object_type, object_id, detail)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [entry.businessId, entry.actorId, entry.actorLabel ?? "", entry.action, entry.objectType ?? "", entry.objectId ?? "", JSON.stringify(entry.detail ?? {})],
  );
}
