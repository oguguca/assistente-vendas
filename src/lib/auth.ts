import "server-only";
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { tokenStatus, type TokenRow } from "./access-rules";
import { one } from "./db";
import { createSessionToken, SESSION_COOKIE, SESSION_DAYS, verifySessionToken } from "./session";

const PARAMS = { N: 16384, r: 8, p: 1 };

function scrypt(password: string, salt: Buffer, len: number, opts: typeof PARAMS): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password, salt, len, opts, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64, PARAMS);
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await scrypt(password, Buffer.from(salt, "base64"), expected.length, { N: +n, r: +r, p: +p });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Hash usado para guardar tokens de acesso (o token em si nunca é gravado). */
export function hashToken(raw: string): string {
  return createHash("sha256").update(raw.trim()).digest("hex");
}

export function generateRawToken(): string {
  return `AV-${randomBytes(24).toString("base64url")}`;
}

export interface User {
  /** E-mail (conta com senha) ou "token:<id>". Usado como autor das movimentações. */
  id: string;
  name: string;
  role: "admin" | "membro";
  kind: "senha" | "token";
  expiresAt: string | null;
}

/** Usuário logado (sessão válida e conta/token ainda válidos), ou null. */
export async function currentUser(): Promise<User | null> {
  const store = await cookies();
  const subject = await verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!subject) return null;

  if (subject.startsWith("token:")) {
    const id = subject.slice(6);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const t = await one<TokenRow & Record<string, unknown>>("select * from access_tokens where id = $1", [id]);
    if (!t || tokenStatus(t) !== "ativo") return null;
    return { id: `Token: ${t.name}`, name: t.name, role: "membro", kind: "token", expiresAt: t.expires_at };
  }

  const u = await one<{ email: string; name: string | null; role: "admin" }>(
    "select email, name, role from app_users where email = $1",
    [subject],
  );
  if (!u) return null;
  return { id: u.email, name: u.name ?? u.email, role: u.role, kind: "senha", expiresAt: null };
}

/** Exige login. Usar no início de toda server action e página protegida. */
export async function requireUser(): Promise<User> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "admin") throw new Error("Apenas administradores podem fazer isso.");
  return user;
}

/** subject = e-mail ou "token:<id>". maxAgeSeconds limita a sessão (ex.: validade do token). */
export async function startSession(subject: string, maxAgeSeconds = SESSION_DAYS * 86_400) {
  const store = await cookies();
  store.set(SESSION_COOKIE, await createSessionToken(subject), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(60, Math.min(maxAgeSeconds, SESSION_DAYS * 86_400)),
  });
}

export async function endSession() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
}
