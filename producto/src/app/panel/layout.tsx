import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/lib/actions/auth";
import { query } from "@/lib/db";
import { platformRole } from "@/eleva/db/access";

export const metadata: Metadata = { title: "Panel", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const operator = (await platformRole(query, user.id)) === "operator";
  return (
    <div className="mx-auto min-h-dvh w-full max-w-3xl px-4 pb-16">
      <header className="flex items-center justify-between gap-3 py-4">
        <Link href="/panel" className="font-display text-xl font-bold">
          Eleva · Panel
        </Link>
        <div className="flex items-center gap-2 text-sm">
          {operator && (
            <Link href="/admin" className="btn btn-secondary btn-sm">
              Consola
            </Link>
          )}
          <span className="hidden text-muted sm:inline" data-testid="session-email">
            {user.email}
          </span>
          <form action={logoutAction}>
            <button className="btn btn-secondary btn-sm" type="submit">
              Salir
            </button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}
