import { getSessionUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { isUuid } from "@/lib/slug";
import { readImage } from "@/eleva/db/catalog-repo";

/**
 * Serves stored photos. Public (and cacheable) only when the image belongs to
 * the published revision of a live business; otherwise the viewer must be a
 * member or operator, and the response is private and never stored.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) return new Response("Imagen no encontrada", { status: 404 });
  const variant = new URL(request.url).searchParams.get("v") === "t" ? "thumb" : "detail";
  const anonymous = await readImage(query, id, variant, null);
  const image = anonymous ?? (await readImage(query, id, variant, (await getSessionUser())?.id ?? null));
  if (!image) return new Response("Imagen no encontrada", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": image.mime,
      "X-Content-Type-Options": "nosniff",
      // Image ids never change content, but visibility can (suspension): keep the public cache short.
      "Cache-Control": anonymous ? "public, max-age=300" : "private, no-store",
    },
  });
}
