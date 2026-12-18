import type { Metadata } from "next";
import Link from "next/link";
import { query } from "@/lib/db";
import { requireOperator } from "@/eleva/server/context";

export const metadata: Metadata = { title: "Consola", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = { draft: "Borrador", demo: "Muestra", live: "En línea", suspended: "Suspendida", archived: "Archivada" };

/** Platform console, operators only. Phase 3 adds leads, sample links and conversion here. */
export default async function AdminHome() {
  const operator = await requireOperator();
  const rows = await query<{ id: string; slug: string; name: string; status: string; products: number; owners: number; revision: number | null; updated_at: string }>(
    `select b.id, b.slug, b.name, b.status, b.updated_at,
            (select count(*)::int from products p where p.business_id = b.id and p.archived_at is null) as products,
            (select count(*)::int from business_memberships m where m.business_id = b.id and m.role = 'owner') as owners,
            (select r.number from catalog_revisions r where r.id = b.published_revision_id) as revision
       from businesses b order by b.updated_at desc`,
  );
  return (
    <div className="mx-auto min-h-dvh w-full max-w-4xl px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold">Consola de Eleva</h1>
        <Link href="/panel" className="btn btn-secondary btn-sm">
          Panel
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted">Operador: {operator.email}</p>
      <table className="mt-5 w-full text-left text-sm">
        <thead>
          <tr className="border-b border-line">
            <th className="py-2">Negocio</th>
            <th>Estado</th>
            <th>Productos</th>
            <th>Titular</th>
            <th>Revisión</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-line">
              <td className="py-2 font-semibold">{row.name}</td>
              <td>{STATUS[row.status] ?? row.status}</td>
              <td>{row.products}</td>
              <td>{row.owners ? "Sí" : "Sin titular"}</td>
              <td>{row.revision ?? "—"}</td>
              <td className="flex gap-2 py-2">
                <Link className="link" href={`/panel/${row.slug}`}>
                  Editar
                </Link>
                <Link className="link" href={`/m/${row.slug}`} target="_blank">
                  Ver carta
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
