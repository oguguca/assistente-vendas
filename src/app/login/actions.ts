"use server";

import { redirect } from "next/navigation";
import { startSession, verifyPassword } from "@/lib/auth";
import { one } from "@/lib/db";

// Freio simples contra tentativas repetidas (por instância do servidor).
const attempts = new Map<string, { n: number; until: number }>();

export async function login(_prev: { error: string } | null, form: FormData): Promise<{ error: string } | null> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const now = Date.now();
  const a = attempts.get(email);
  if (a && a.n >= 5 && a.until > now) {
    return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };
  }

  const user = await one<{ email: string; password_hash: string }>(
    "select email, password_hash from app_users where email = $1",
    [email],
  );
  // Verifica mesmo sem usuário para não revelar quais e-mails existem.
  const ok = await verifyPassword(password, user?.password_hash ?? "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA");
  if (!user || !ok) {
    const n = (a && a.until > now ? a.n : 0) + 1;
    attempts.set(email, { n, until: now + 10 * 60_000 });
    return { error: "E-mail ou senha incorretos." };
  }
  attempts.delete(email);
  await startSession(user.email);
  redirect("/");
}
