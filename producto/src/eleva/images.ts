/**
 * Image intake for uploads and imports: check the bytes (not the name),
 * decode with a pixel limit, drop metadata and re-encode a detail and a
 * thumbnail as WebP. Images are stored per business under opaque ids and
 * deduplicated by the hash of the source bytes.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import type { Q } from "./db/types";
import { one } from "./db/types";

export const IMAGE_LIMITS = {
  maxBytes: 8 * 1024 * 1024,
  maxPixels: 40_000_000,
  minSide: 64,
  detailSide: 1200,
  thumbSide: 480,
};

export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length >= 12 && b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export type ProcessedImage = {
  sourceSha256: string;
  width: number;
  height: number;
  detail: Buffer;
  thumb: Buffer;
};

export class ImageRejected extends Error {}

export async function processImage(input: Uint8Array): Promise<ProcessedImage> {
  if (input.byteLength === 0 || input.byteLength > IMAGE_LIMITS.maxBytes) throw new ImageRejected("La foto debe pesar hasta 8 MB.");
  if (!sniffImage(input)) throw new ImageRejected("Usá una foto JPG, PNG o WebP.");
  const source = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  let meta: sharp.Metadata;
  try {
    meta = await sharp(source, { limitInputPixels: IMAGE_LIMITS.maxPixels, failOn: "error" }).metadata();
  } catch {
    throw new ImageRejected("No pudimos leer esa foto. Probá con otra.");
  }
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;
  if (width < IMAGE_LIMITS.minSide || height < IMAGE_LIMITS.minSide) throw new ImageRejected("La foto es demasiado chica.");
  if (width * height > IMAGE_LIMITS.maxPixels) throw new ImageRejected("La foto tiene demasiados píxeles.");
  const pipeline = (side: number, quality: number) =>
    sharp(source, { limitInputPixels: IMAGE_LIMITS.maxPixels })
      .rotate()
      .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
      .webp({ quality })
      .toBuffer();
  // sharp writes no EXIF/XMP/ICC metadata unless asked (withMetadata), so the output is clean.
  const [detail, thumb] = await Promise.all([pipeline(IMAGE_LIMITS.detailSide, 82), pipeline(IMAGE_LIMITS.thumbSide, 78)]);
  return { sourceSha256: createHash("sha256").update(source).digest("hex"), width, height, detail, thumb };
}

/** Stores a processed image for a business, reusing the row when the same source bytes were already stored. */
export async function storeImage(query: Q, businessId: string, image: ProcessedImage): Promise<{ id: string; reused: boolean }> {
  const existing = await one<{ id: string }>(query, "select id from images where business_id = $1 and source_sha256 = $2", [businessId, image.sourceSha256]);
  if (existing) return { id: existing.id, reused: true };
  const row = await one<{ id: string }>(
    query,
    `insert into images (business_id, mime, bytes, thumb_mime, thumb_bytes, source_sha256, width, height)
     values ($1, 'image/webp', $2, 'image/webp', $3, $4, $5, $6) returning id`,
    [businessId, image.detail, image.thumb, image.sourceSha256, image.width, image.height],
  );
  return { id: row!.id, reused: false };
}

/**
 * Removes images of one business that nothing references: no product, no logo
 * and no published revision (current or past). Published data is never touched.
 */
export async function purgeOrphanImages(query: Q, businessId: string): Promise<number> {
  const rows = await query<{ id: string }>(
    `delete from images i
      where i.business_id = $1
        and not exists (select 1 from products p where p.business_id = i.business_id and p.image_id = i.id)
        and not exists (select 1 from businesses b where b.id = i.business_id and b.logo_image_id = i.id)
        and not exists (select 1 from banners x where x.business_id = i.business_id and x.image_id = i.id)
        and not exists (select 1 from catalog_revisions r where r.business_id = i.business_id and i.id = any(r.image_ids))
      returning i.id`,
    [businessId],
  );
  return rows.length;
}
