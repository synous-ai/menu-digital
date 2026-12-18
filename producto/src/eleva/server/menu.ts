import "server-only";

import type { CatalogSnapshot, MenuMode } from "../domain/catalog";
import { isWhatsappDigits } from "../domain/inquiry";
import { buildDraftSnapshot, loadPublished } from "../db/catalog-repo";
import { one } from "../db/types";
import { appDb, optionalAccess } from "./context";

export type ResolvedMenu = { snapshot: CatalogSnapshot; mode: MenuMode; whatsapp: string | null; isPublic: boolean };

/**
 * Decides what a visitor may see at /m/[slug]:
 * - live business with a published revision: everyone sees that revision;
 * - demo, draft or suspended: only members and operators (otherwise "not found");
 * - ?vista=borrador: the unpublished draft, members and operators only.
 * WhatsApp opens only for live businesses with a verified number and ordering enabled.
 */
export async function resolveMenu(slug: string, wantsDraft: boolean): Promise<ResolvedMenu | null> {
  const viewer = await optionalAccess(slug);
  if (wantsDraft) {
    if (!viewer) return null;
    const draft = await buildDraftSnapshot(appDb.query, viewer.access.businessId);
    return draft ? { snapshot: draft, mode: "preview", whatsapp: null, isPublic: false } : null;
  }
  const published = await loadPublished(appDb.query, slug);
  if (!published) return null;
  const status = published.snapshot.status;
  const isPublic = status === "live";
  if (!isPublic && !viewer) return null;
  if (status === "archived" && viewer?.access.role !== "operator") return null;

  let whatsapp: string | null = null;
  if (isPublic) {
    const channel = await one<{ whatsapp: string; whatsapp_verified: boolean; ordering_enabled: boolean }>(
      appDb.query,
      "select whatsapp, whatsapp_verified, ordering_enabled from businesses where id = $1",
      [published.snapshot.businessId],
    );
    if (channel?.whatsapp_verified && channel.ordering_enabled && isWhatsappDigits(channel.whatsapp)) whatsapp = channel.whatsapp;
  }
  return { snapshot: published.snapshot, mode: whatsapp ? "live" : "demo", whatsapp, isPublic };
}
