"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { PanelProduct } from "../../db/catalog-repo";
import { foldText } from "../../domain/catalog";
import { formatCents } from "../../domain/money";
import { publishAction, toggleAvailabilityAction, type ActionState } from "../../server/panel-actions";

const REVIEW_LABELS: Record<string, string> = {
  price_missing: "precio a confirmar",
  confirm_lead_time: "confirmar anticipación",
  confirm_group_and_size: "confirmar presentación",
  confirm_choices_and_surcharges: "confirmar opciones",
  description_missing: "sin descripción",
  legacy_zero_price: "precio en cero a revisar",
};

export function PublishBar({ slug, canPublish, hasChanges, published }: { slug: string; canPublish: boolean; hasChanges: boolean; published: boolean }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(publishAction, {});
  return (
    <section className="card mt-4 flex flex-wrap items-center justify-between gap-3" aria-label="Publicación">
      <div className="text-sm">
        {state.message ? (
          <p role="status" className={state.ok ? "font-semibold" : "field-error"}>
            {state.message}
          </p>
        ) : hasChanges ? (
          <p>
            <b>Hay cambios sin publicar.</b> Revisalos en la{" "}
            <Link className="link" href={`/m/${slug}?vista=borrador`} target="_blank">
              vista previa
            </Link>{" "}
            antes de publicar.
          </p>
        ) : (
          <p>{published ? "La carta está al día con tus cambios." : "Todavía no publicaste esta carta."}</p>
        )}
      </div>
      {canPublish && (
        <form action={action}>
          <input type="hidden" name="slug" value={slug} />
          <button className="btn btn-primary" type="submit" disabled={pending || (!hasChanges && !state.ok && published)}>
            {pending ? "Publicando…" : "Publicar cambios"}
          </button>
        </form>
      )}
    </section>
  );
}

export function CatalogList({ slug, products }: { slug: string; products: PanelProduct[] }) {
  const [search, setSearch] = useState("");
  const needle = foldText(search.trim());
  const shown = products.filter((product) => !needle || foldText(`${product.title} ${product.category} ${product.presentation ?? ""}`).includes(needle));
  return (
    <section className="mt-5" aria-label="Productos">
      <label className="label" htmlFor="buscar">
        Buscá un producto
      </label>
      <input id="buscar" className="field" type="search" placeholder="Por ejemplo, pavlova" value={search} onChange={(event) => setSearch(event.target.value)} />
      <p className="sr-only" aria-live="polite">
        {shown.length} productos
      </p>
      <ul className="mt-3 grid gap-2">
        {shown.map((product) => (
          <li key={product.id} className="card flex flex-wrap items-center gap-3 p-3" data-testid={`product-${product.title}`}>
            {product.imageId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/img/${product.imageId}?v=t`} alt="" width={56} height={56} className="h-14 w-14 rounded-xl object-cover" loading="lazy" />
            ) : (
              <div className="h-14 w-14 rounded-xl bg-brand-tint" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {product.title}
                {product.presentation ? <span className="font-normal text-muted"> · {product.presentation}</span> : null}
              </p>
              <p className="text-sm text-muted">
                {product.category}
                {" · "}
                <b className="text-ink">{product.priceMode === "quote" ? "A consultar" : formatCents(product.priceCents!)}</b>
                {!product.available && <span className="ml-1 font-semibold text-danger">· Pausado</span>}
                {product.review.filter((flag) => REVIEW_LABELS[flag]).length > 0 && (
                  <span> · {product.review.map((flag) => REVIEW_LABELS[flag]).filter(Boolean).join(", ")}</span>
                )}
              </p>
            </div>
            <div className="flex gap-2">
              <Link className="btn btn-secondary btn-sm" href={`/panel/${slug}/producto/${product.id}#precio`}>
                Cambiar precio
              </Link>
              <form action={toggleAvailabilityAction}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="productId" value={product.id} />
                <input type="hidden" name="version" value={product.version} />
                <input type="hidden" name="available" value={product.available ? "0" : "1"} />
                <button className="btn btn-secondary btn-sm" type="submit">
                  {product.available ? "Pausar" : "Reanudar"}
                </button>
              </form>
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className="text-muted">Sin coincidencias. Probá con otro nombre.</li>}
      </ul>
    </section>
  );
}
