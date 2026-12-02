"use server";

import { redirect } from "next/navigation";
import { expiryFromActivation, looksLikeToken, tokenStatus, type TokenRow } from "@/lib/access-rules";
import { hashPassword, hashToken, startSession, verifyPassword } from "@/lib/auth";
import { one, tx } from "@/lib/db";

type State = { error: string } | null;

// Freio simples contra tentativas repetidas (por instância do servidor).
const attempts = new Map<string, { n: number; until: number }>();

function blocked(key: string): boolean {
  const a = attempts.get(key);
  return Boolean(a && a.n >= 5 && a.until > Date.now());
}

function fail(key: string) {
  const now = Date.now();
  const a = attempts.get(key);
  attempts.set(key, { n: (a && a.until > now ? a.n : 0) + 1, until: now + 10 * 60_000 });
}

/** Cria a conta do administrador. Só funciona enquanto não existe nenhuma conta. */
export async function createFirstAdmin(_prev: State, form: FormData): Promise<State> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  if (!name) return { error: "Informe seu nome." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "E-mail inválido." };
  if (password.length < 10) return { error: "A senha precisa ter pelo menos 10 caracteres." };
  if (password !== confirm) return { error: "As senhas não conferem." };

  const hash = await hashPassword(password);
  const created = await tx(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext('primeira_conta'))");
    const { rows } = await c.query<{ n: number }>("select count(*)::int as n from app_users");
    if (rows[0].n > 0) return false;
    await c.query("insert into app_users (email, name, password_hash, role) values ($1, $2, $3, 'admin')", [email, name, hash]);
    return true;
  });
  if (!created) return { error: "A conta de administrador já existe. Entre com e-mail e senha ou com um token." };
  await startSession(email);
  redirect("/");
}

export async function loginWithPassword(_prev: State, form: FormData): Promise<State> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (blocked(`senha:${email}`)) return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };

  const user = await one<{ email: string; password_hash: string }>("select email, password_hash from app_users where email = $1", [email]);
  // Verifica mesmo sem usuário para não revelar quais e-mails existem.
  const ok = await verifyPassword(password, user?.password_hash ?? "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA");
  if (!user || !ok) {
    fail(`senha:${email}`);
    return { error: "E-mail ou senha incorretos." };
  }
  attempts.delete(`senha:${email}`);
  await startSession(user.email);
  redirect("/");
}

export async function loginWithToken(_prev: State, form: FormData): Promise<State> {
  const raw = String(form.get("token") ?? "").trim();
  if (blocked("token")) return { error: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };
  if (!looksLikeToken(raw)) {
    fail("token");
    return { error: "Token inválido. Confira se copiou o token inteiro (começa com AV-)." };
  }

  const result = await tx<{ error: string } | { id: string; expiresAt: string }>(async (c) => {
    const { rows } = await c.query<TokenRow>("select * from access_tokens where token_hash = $1 for update", [hashToken(raw)]);
    const t = rows[0];
    if (!t) return { error: "Token inválido." };
    const status = tokenStatus(t);
    if (status === "revogado") return { error: "Este token foi revogado pelo administrador." };
    if (status === "nao_ativado") return { error: "Este token expirou: ele precisava ser usado em até 2 horas depois de gerado. Peça um novo." };
    if (status === "expirado") return { error: "Este token expirou (validade de 30 dias). Peça um novo ao administrador." };

    let expiresAt = t.expires_at;
    if (status === "aguardando") {
      expiresAt = expiryFromActivation().toISOString();
      await c.query("update access_tokens set activated_at = now(), expires_at = $2, last_used_at = now() where id = $1", [t.id, expiresAt]);
    } else {
      await c.query("update access_tokens set last_used_at = now() where id = $1", [t.id]);
    }
    return { id: t.id, expiresAt: expiresAt! };
  });

  if ("error" in result) {
    fail("token");
    return { error: result.error };
  }
  attempts.delete("token");
  const seconds = Math.floor((new Date(result.expiresAt).getTime() - Date.now()) / 1000);
  await startSession(`token:${result.id}`, seconds);
  redirect("/");
}
