"use server";

import { redirect } from "next/navigation";
import { clientAddress, createSession, destroySession } from "@/lib/auth";
import { findUserByEmail } from "@/lib/data";
import { isEmail, readText, type FormState } from "@/lib/form";
import { getDummyHash, verifyPassword } from "@/lib/password";
import { clearAttempts, isLimited, recordAttempt } from "@/lib/rate-limit";

export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const email = readText(formData, "email", 254).toLowerCase();
  const password = String(formData.get("password") ?? "");
  const values = { email };
  if (!isEmail(email) || password.length === 0 || password.length > 200) {
    return { message: "Escribe tu correo y tu contraseña.", values };
  }

  // Dos límites: por cuenta (frena a quien prueba claves contra un correo) y
  // por dirección (frena a quien prueba muchos correos desde el mismo sitio).
  const accountKey = `entrar:cuenta:${email}`;
  const addressKey = `entrar:origen:${await clientAddress()}`;
  if (isLimited(accountKey, 8) || isLimited(addressKey, 40)) {
    return { message: "Demasiados intentos. Espera unos minutos y vuelve a probar.", values };
  }

  const user = await findUserByEmail(email);
  // Si el correo no existe se comprueba igual contra un hash de relleno,
  // para que la respuesta tarde lo mismo y no revele qué correos tienen cuenta.
  const valid = await verifyPassword(password, user?.password_hash ?? (await getDummyHash()));
  if (!user || !valid) {
    recordAttempt(accountKey);
    recordAttempt(addressKey);
    return { message: "Correo o contraseña incorrectos.", values };
  }

  clearAttempts(accountKey);
  await createSession(user.id);
  redirect("/panel");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/entrar");
}
