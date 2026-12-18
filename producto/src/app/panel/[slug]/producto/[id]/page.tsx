import Link from "next/link";
import { notFound } from "next/navigation";
import { query } from "@/lib/db";
import { isUuid } from "@/lib/slug";
import { getPanelProduct } from "@/eleva/db/catalog-repo";
import { requireAccess } from "@/eleva/server/context";
import { ProductEditor } from "@/eleva/ui/panel/ProductEditor";

export default async function EditProduct({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const { access } = await requireAccess(slug, "edit_catalog");
  const product = isUuid(id) ? await getPanelProduct(query, access.businessId, id) : null;
  if (!product) notFound();
  return (
    <main>
      <Link href={`/panel/${slug}`} className="link text-sm">
        ← Volver a la carta
      </Link>
      <h1 className="mt-2 font-display text-2xl font-bold">Editar producto</h1>
      <p className="text-sm text-muted">
        {product.category}
        {product.presentation ? ` · ${product.presentation}` : ""}
        {product.ownerEdited.length ? " · editado a mano" : ""}
      </p>
      {/* Keyed by id, not version: a successful save revalidates this page and must keep its confirmation. */}
      <ProductEditor key={product.id} slug={slug} product={product} />
    </main>
  );
}
