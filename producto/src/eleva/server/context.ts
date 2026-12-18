import "server-only";

import { notFound } from "next/navigation";
import { getSessionUser, requireUser, type SessionUser } from "@/lib/auth";
import { query, transaction } from "@/lib/db";
import { accessBySlug, can, platformRole, type Access, type Permission } from "../db/access";
import type { Db } from "../db/types";

/** The application database behind the Eleva data layer. */
export const appDb: Db = { query, transaction };

/**
 * Gate for every protected page and action: the session decides who, the slug
 * only selects which business. Without permission the business "does not
 * exist", same as an unknown slug.
 */
export async function requireAccess(slug: string, permission: Permission): Promise<{ user: SessionUser; access: Access }> {
  const user = await requireUser();
  const access = await accessBySlug(query, user.id, String(slug ?? "").slice(0, 60));
  if (!access || !can(access, permission)) notFound();
  return { user, access };
}

/** Optional access for public routes: null when there is no session or no right on that business. */
export async function optionalAccess(slug: string): Promise<{ user: SessionUser; access: Access } | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const access = await accessBySlug(query, user.id, slug);
  return access ? { user, access } : null;
}

/** Platform console (/admin): operators only, from the database role, never from an email list. */
export async function requireOperator(): Promise<SessionUser> {
  const user = await requireUser();
  if ((await platformRole(query, user.id)) !== "operator") notFound();
  return user;
}
