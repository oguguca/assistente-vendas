"use server";

import { revalidatePath } from "next/cache";
import { generateRawToken, hashToken, requireAdmin } from "@/lib/auth";
import { one, sql } from "@/lib/db";

export type GenerateState =
  | { ok: true; token: string; name: string; activateBy: string }
  | { ok: false; error: string }
  | null;

export async function generateToken(_prev: GenerateState, form: FormData): Promise<GenerateState> {
  let admin;
  try {
    admin = await requireAdmin();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { ok: false, error: "Dê um nome ao token (ex.: o nome da pessoa)." };
  if (name.length > 80) return { ok: false, error: "Nome muito longo." };

  const raw = generateRawToken();
  const row = await one<{ activate_by: string }>(
    `insert into access_tokens (name, token_hash, token_prefix, created_by, activate_by)
     values ($1, $2, $3, $4, now() + interval '2 hours')
     returning activate_by`,
    [name, hashToken(raw), raw.slice(0, 7), admin.id],
  );
  revalidatePath("/admin");
  return { ok: true, token: raw, name, activateBy: row!.activate_by };
}

export async function revokeToken(id: string) {
  await requireAdmin();
  await sql("update access_tokens set revoked_at = now() where id = $1 and revoked_at is null", [id]);
  revalidatePath("/admin");
}
