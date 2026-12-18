import Link from "next/link";
import { query } from "@/lib/db";
import { listPanelProducts, loadPublished } from "@/eleva/db/catalog-repo";
import { one } from "@/eleva/db/types";
import { requireAccess } from "@/eleva/server/context";
import { CatalogList, PublishBar } from "@/eleva/ui/panel/PanelCatalog";

export default async function BusinessPanel({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { access } = await requireAccess(slug, "view_draft");
  const business = await one<{ name: string; draft_version: number }>(query, "select name, draft_version from businesses where id = $1", [access.businessId]);
  const products = await listPanelProducts(query, access.businessId);
  const published = await loadPublished(query, slug);
  const hasChanges = !published || published.publishedDraftVersion !== published.draftVersion;
  return (
    <main>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">{business?.name}</h1>
          <p className="text-sm text-muted">
            {access.status === "demo" ? "Muestra privada" : access.status === "live" ? "Carta en línea" : "Borrador"} · {products.length} productos
            {published ? ` · revisión publicada ${published.revision}` : " · sin publicar"}
          </p>
        </div>
        <Link href={`/m/${slug}`} className="btn btn-secondary btn-sm" target="_blank">
          Ver carta
        </Link>
      </div>
      <PublishBar slug={slug} canPublish={access.role !== "editor"} hasChanges={hasChanges} published={!!published} />
      <CatalogList slug={slug} products={products} />
    </main>
  );
}
