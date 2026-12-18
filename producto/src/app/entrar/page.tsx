import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/panel/AuthForms";
import { AuthShell } from "@/components/ui/SiteChrome";
import { getSessionUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Entrar", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Eleva: accounts are created by invitation. There is no public signup and no sample credential hint. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ clave?: string | string[] }> }) {
  if (await getSessionUser()) redirect("/panel");
  const passwordChanged = (await searchParams).clave === "cambiada";

  return (
    <AuthShell
      title="Entrá a tu panel"
      intro="Administrá tu carta: precios, fotos y disponibilidad."
      footer={<p className="text-muted">¿No tenés cuenta? Te la habilita el equipo de Eleva con una invitación.</p>}
    >
      {passwordChanged && (
        <p role="status" className="mb-4 rounded-field bg-brand-tint px-3 py-2.5 text-sm font-semibold">
          Contraseña cambiada. Entrá con tu contraseña nueva.
        </p>
      )}
      <LoginForm />
      <p className="mt-3 text-center">
        <Link href="/recuperar" className="link text-sm">
          ¿Olvidaste tu contraseña?
        </Link>
      </p>
    </AuthShell>
  );
}
