"use client";

import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";
import type { PanelProduct } from "../../db/catalog-repo";
import { saveProductAction, type ActionState } from "../../server/panel-actions";
import { shrinkPhoto } from "./shrinkPhoto";

const pesos = (cents: number | null) => (cents === null ? "" : new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(cents / 100));

export function ProductEditor({ slug, product }: { slug: string; product: PanelProduct }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveProductAction, {});
  const [mode, setMode] = useState(product.priceMode);
  const [photo, setPhoto] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });

  // Replace the chosen file with a smaller copy so the upload fits the hosting body limit.
  async function onPhoto(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return setPhoto({ busy: false, error: null });
    setPhoto({ busy: true, error: null });
    const result = await shrinkPhoto(file);
    if (!result.ok) {
      input.value = "";
      return setPhoto({ busy: false, error: result.message });
    }
    if (result.file !== file) {
      const transfer = new DataTransfer();
      transfer.items.add(result.file);
      input.files = transfer.files;
    }
    setPhoto({ busy: false, error: null });
  }
  const version = state.ok && state.version ? state.version : product.version;
  return (
    <form action={action} className="card mt-4 grid gap-4" encType="multipart/form-data">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="productId" value={product.id} />
      <input type="hidden" name="version" value={version} />
      {state.message && (
        <div role={state.ok ? "status" : "alert"} className={state.ok ? "rounded-field bg-brand-tint px-3 py-2.5 text-sm font-semibold" : "field-error"}>
          {state.message}
          {state.conflict && (
            <>
              {" "}
              <a className="link" href={`/panel/${slug}/producto/${product.id}`}>
                Ver la versión actual
              </a>
            </>
          )}
        </div>
      )}
      <label className="grid gap-1">
        <span className="label">Nombre</span>
        <input className="field" name="title" required minLength={2} maxLength={80} defaultValue={product.title} />
      </label>
      <fieldset className="grid gap-2" id="precio">
        <legend className="label">Precio</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" name="priceMode" value="fixed" checked={mode === "fixed"} onChange={() => setMode("fixed")} /> Precio fijo
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="priceMode" value="quote" checked={mode === "quote"} onChange={() => setMode("quote")} /> A consultar
          </label>
        </div>
        {mode === "fixed" && (
          <label className="grid gap-1">
            <span className="hint">Precio en pesos argentinos</span>
            <input className="field" name="price" inputMode="decimal" required defaultValue={pesos(product.priceCents)} aria-invalid={state.field === "price"} autoFocus />
          </label>
        )}
      </fieldset>
      <label className="grid gap-1">
        <span className="label">Descripción</span>
        <textarea className="field" name="description" rows={3} maxLength={600} defaultValue={product.description} />
      </label>
      <div className="grid gap-1">
        <span className="label">Foto</span>
        {product.imageId && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/img/${product.imageId}?v=t`} alt="Foto actual" width={96} height={96} className="h-24 w-24 rounded-xl object-cover" />
        )}
        <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} aria-invalid={state.field === "photo" || !!photo.error} aria-describedby="photo-hint" />
        <span id="photo-hint" className="hint" aria-live="polite">
          {photo.busy ? "Preparando la foto…" : "JPG, PNG o WebP. La achicamos y optimizamos antes de guardar."}
        </span>
        {photo.error && (
          <span role="alert" className="field-error">
            {photo.error}
          </span>
        )}
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" name="available" defaultChecked={product.available} /> Permitir pedidos de esta presentación
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-primary" type="submit" disabled={pending || photo.busy}>
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
        <Link className="btn btn-secondary" href={`/panel/${slug}`}>
          Volver a la carta
        </Link>
      </div>
    </form>
  );
}
