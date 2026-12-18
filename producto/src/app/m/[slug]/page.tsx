import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { resolveMenu } from "@/eleva/server/menu";
import { CartaView } from "@/eleva/ui/CartaView";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ vista?: string | string[] }> };

const ENV = process.env.ELEVA_ENV ?? (process.env.NODE_ENV === "production" ? "prod" : "dev");

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const menu = await resolveMenu(slug, (await searchParams).vista === "borrador");
  if (!menu) return { title: "Carta no encontrada", robots: { index: false, follow: false } };
  return {
    title: { absolute: `${menu.snapshot.name}${menu.snapshot.profile.tagline ? ` · ${menu.snapshot.profile.tagline}` : ""}` },
    description: menu.snapshot.profile.tagline || undefined,
    // Samples, drafts and previews are never indexed.
    robots: menu.isPublic && menu.mode !== "preview" ? undefined : { index: false, follow: false },
    referrer: menu.isPublic ? "strict-origin-when-cross-origin" : "no-referrer",
  };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#def3fa" };

export default async function MenuPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const wantsDraft = (await searchParams).vista === "borrador";
  const menu = await resolveMenu(slug, wantsDraft);
  if (!menu) notFound();
  const notice =
    menu.mode === "preview"
      ? "Vista previa del borrador: estos cambios todavía no están publicados."
      : !menu.isPublic
        ? "Muestra privada: solo la ven las personas autorizadas. Las consultas son simuladas."
        : undefined;
  return <CartaView snapshot={menu.snapshot} mode={menu.mode} env={ENV} previewNotice={notice} />;
}
