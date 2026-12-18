/**
 * Who may do what with a business. Every protected read or write derives
 * the business from the request (slug or id only *selects* it) and then
 * checks the session user's membership or platform role here, on the server.
 */
import type { Q } from "./types";
import { one } from "./types";

export type BusinessRole = "owner" | "editor";
export type PlatformRole = "operator" | "support";
export type Access = { businessId: string; slug: string; status: string; role: BusinessRole | "operator" };

export type Permission = "view_draft" | "edit_catalog" | "publish";

const ALLOWED: Record<Permission, Array<Access["role"]>> = {
  view_draft: ["owner", "editor", "operator"],
  edit_catalog: ["owner", "editor", "operator"],
  publish: ["owner", "operator"],
};

export async function platformRole(query: Q, userId: string): Promise<PlatformRole | null> {
  const row = await one<{ role: PlatformRole }>(query, "select role from platform_roles where user_id = $1", [userId]);
  return row?.role ?? null;
}

/** Resolves the business by slug and the user's effective role on it, or null when the user has none. */
export async function accessBySlug(query: Q, userId: string, slug: string): Promise<Access | null> {
  const row = await one<{ id: string; slug: string; status: string; role: BusinessRole | null; platform: PlatformRole | null }>(
    query,
    `select b.id, b.slug, b.status, m.role, p.role as platform
       from businesses b
       left join business_memberships m on m.business_id = b.id and m.user_id = $1
       left join platform_roles p on p.user_id = $1
      where b.slug = $2`,
    [userId, slug],
  );
  if (!row) return null;
  if (row.role) return { businessId: row.id, slug: row.slug, status: row.status, role: row.role };
  if (row.platform === "operator") return { businessId: row.id, slug: row.slug, status: row.status, role: "operator" };
  return null;
}

export async function accessById(query: Q, userId: string, businessId: string): Promise<Access | null> {
  const row = await one<{ slug: string }>(query, "select slug from businesses where id = $1", [businessId]);
  return row ? accessBySlug(query, userId, row.slug) : null;
}

export const can = (access: Access | null, permission: Permission) => !!access && ALLOWED[permission].includes(access.role);

/** Businesses visible in the panel switcher: own memberships, or all of them for an operator. */
export async function listAccessible(query: Q, userId: string) {
  const role = await platformRole(query, userId);
  if (role === "operator") {
    return query<{ id: string; slug: string; name: string; status: string; role: string }>(
      `select id, slug, name, status, 'operator' as role from businesses where status <> 'archived' order by name`,
    );
  }
  return query<{ id: string; slug: string; name: string; status: string; role: string }>(
    `select b.id, b.slug, b.name, b.status, m.role
       from business_memberships m join businesses b on b.id = m.business_id
      where m.user_id = $1 and b.status <> 'archived'
      order by b.name`,
    [userId],
  );
}
