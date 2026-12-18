import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { listAccessible } from "@/eleva/db/access";

const STATUS: Record<string, string> = { draft: "Borrador", demo: "Muestra", live: "En línea", suspended: "Suspendida" };

/** Business switcher: an owner with one shop goes straight to it. */
export default async function PanelHome() {
  const user = await requireUser();
  const businesses = await listAccessible(query, user.id);
  if (businesses.length === 1) redirect(`/panel/${businesses[0].slug}`);
  return (
    <main>
      <h1 className="font-display text-2xl font-bold">Tus cartas</h1>
      {businesses.length === 0 ? (
        <p className="mt-4 text-muted">Tu cuenta todavía no administra ninguna carta. Pedile acceso al equipo de Eleva.</p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {businesses.map((business) => (
            <li key={business.id}>
              <Link href={`/panel/${business.slug}`} className="card flex items-center justify-between">
                <span className="font-semibold">{business.name}</span>
                <span className="text-sm text-muted">{STATUS[business.status] ?? business.status}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
