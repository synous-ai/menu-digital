/**
 * Shrinks a photo in the browser before upload. Hosting platforms cap request
 * bodies (Vercel: 4.5 MB), and phone photos are often larger. The server still
 * validates and re-encodes everything (src/eleva/images.ts); this only makes
 * the upload fit and faster on mobile data.
 */
export const UPLOAD_MAX_BYTES = 3_800_000;
const MAX_SIDE = 2400;

export type ShrinkResult = { ok: true; file: File } | { ok: false; message: string };

export async function shrinkPhoto(file: File): Promise<ShrinkResult> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    return { ok: false, message: "Elegí una foto JPG, PNG o WebP." };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return file.size <= UPLOAD_MAX_BYTES ? { ok: true, file } : { ok: false, message: "No pudimos leer esa foto. Probá con otra." };
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= UPLOAD_MAX_BYTES) {
    bitmap.close();
    return { ok: true, file };
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    return { ok: false, message: "No pudimos preparar la foto. Probá con otra." };
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.86, 0.75, 0.62]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size <= UPLOAD_MAX_BYTES) {
      const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
      return { ok: true, file: new File([blob], name, { type: "image/jpeg" }) };
    }
  }
  return { ok: false, message: "La foto es demasiado pesada. Probá con otra." };
}
