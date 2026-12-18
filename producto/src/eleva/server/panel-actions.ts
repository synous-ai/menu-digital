"use server";

import { revalidatePath } from "next/cache";
import { transaction } from "@/lib/db";
import { parsePesosToCents } from "../domain/money";
import { publishRevision, updateProduct, type EditResult, type ProductPatch } from "../db/catalog-repo";
import { ImageRejected, processImage, storeImage, type ProcessedImage } from "../images";
import { isUuid } from "@/lib/slug";
import { requireAccess } from "./context";

export type ActionState = { ok?: boolean; message?: string; conflict?: boolean; version?: number; field?: string };

const str = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

/** Product id and version as sent by the form, or null when they are not well formed (forged or stale markup). */
function target(form: FormData): { productId: string; version: number } | null {
  const productId = str(form, "productId");
  const version = Number(str(form, "version"));
  if (!isUuid(productId) || !Number.isInteger(version) || version < 1 || version > 2_147_483_647) return null;
  return { productId, version };
}

/** Rolls back the transaction (and the photo stored in it) when the update is refused. */
class Refused extends Error {
  constructor(readonly result: Exclude<EditResult, { ok: true }>) {
    super("refused");
  }
}

/**
 * Saves the product editor. The slug and product id in the form only select
 * the resource: access is derived from the session, the update is scoped by
 * business_id and guarded by the version the editor saw.
 */
export async function saveProductAction(_previous: ActionState, form: FormData): Promise<ActionState> {
  const { user, access } = await requireAccess(str(form, "slug"), "edit_catalog");
  const picked = target(form);
  if (!picked) return { message: "Ese producto no existe en esta carta." };
  const { productId, version } = picked;

  const patch: ProductPatch = {
    title: str(form, "title").replace(/\s+/g, " ").trim(),
    description: str(form, "description").trim(),
    available: str(form, "available") === "on",
  };
  if (str(form, "priceMode") === "quote") {
    patch.priceMode = "quote";
    patch.priceCents = null;
  } else {
    const cents = parsePesosToCents(str(form, "price"));
    if (cents === null) return { message: "Ingresá el precio en pesos, por ejemplo 57000 o 57.000.", field: "price" };
    patch.priceMode = "fixed";
    patch.priceCents = cents;
  }

  const photo = form.get("photo");
  let processed: ProcessedImage | null = null;
  if (photo && typeof photo !== "string" && photo.size > 0) {
    try {
      processed = await processImage(new Uint8Array(await photo.arrayBuffer()));
    } catch (error) {
      if (error instanceof ImageRejected) return { message: error.message, field: "photo" };
      throw error;
    }
  }

  let result: EditResult;
  try {
    result = await transaction(async (q) => {
      if (processed) patch.imageId = (await storeImage(q, access.businessId, processed)).id;
      const edit = await updateProduct(q, access.businessId, productId, version, patch, user.id);
      if (!edit.ok) throw new Refused(edit);
      return edit;
    });
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    result = error.result;
  }
  if (!result.ok) return { message: result.message, conflict: result.reason === "conflict", version: result.currentVersion };
  revalidatePath(`/panel/${access.slug}`);
  return { ok: true, version: result.version, message: "Cambios guardados en el borrador. Publicá para que se vean en la carta." };
}

/** Quick pause / resume from the product list. */
export async function toggleAvailabilityAction(form: FormData): Promise<void> {
  const { user, access } = await requireAccess(str(form, "slug"), "edit_catalog");
  const picked = target(form);
  if (!picked) return;
  // A stale toggle is refused by the version guard; the revalidated list then shows the current state.
  await transaction((q) => updateProduct(q, access.businessId, picked.productId, picked.version, { available: str(form, "available") === "1" }, user.id));
  revalidatePath(`/panel/${access.slug}`);
}

/** Publishes the draft as a new revision and refreshes only this business's pages. */
export async function publishAction(_previous: ActionState, form: FormData): Promise<ActionState> {
  const { user, access } = await requireAccess(str(form, "slug"), "publish");
  const result = await transaction((q) => publishRevision(q, access.businessId, user.id));
  if (!result.ok) {
    return { message: result.reason === "owner_required" ? "Para publicar una carta en vivo hace falta un titular." : "No se pudo publicar esta carta." };
  }
  revalidatePath(`/m/${access.slug}`);
  revalidatePath(`/panel/${access.slug}`);
  return { ok: true, message: `Publicado (revisión ${result.number}). Recargá la carta para verlo.` };
}
