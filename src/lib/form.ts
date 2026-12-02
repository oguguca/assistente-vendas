import { parseDecimal } from "./format";

export function str(f: FormData, name: string): string {
  return String(f.get(name) ?? "").trim();
}

export function optStr(f: FormData, name: string): string | null {
  const v = str(f, name);
  return v === "" ? null : v;
}

/** Número no padrão brasileiro. Lança erro com o nome do campo se for inválido. */
export function num(f: FormData, name: string, label: string, opts: { min?: number; max?: number; fallback?: number } = {}): number {
  const raw = str(f, name);
  const n = raw === "" ? (opts.fallback ?? null) : parseDecimal(raw);
  if (n === null) throw new Error(`Preencha "${label}" com um número (ex.: 12,50).`);
  if (opts.min !== undefined && n < opts.min) throw new Error(`"${label}" não pode ser menor que ${opts.min}.`);
  if (opts.max !== undefined && n > opts.max) throw new Error(`"${label}" não pode ser maior que ${opts.max}.`);
  return n;
}

export function bool(f: FormData, name: string): boolean {
  const v = f.get(name);
  return v === "on" || v === "true" || v === "1";
}

export type ActionResult = { ok: true; message?: string } | { ok: false; error: string };

export async function attempt(fn: () => Promise<string | void>): Promise<ActionResult> {
  try {
    const message = await fn();
    return { ok: true, message: message ?? undefined };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    const code = (e as { code?: string })?.code;
    if (code === "23505") return { ok: false, error: "Já existe um registro com esse valor (duplicado)." };
    if (code === "23503") return { ok: false, error: "Este item está sendo usado em outro cadastro." };
    return { ok: false, error: e instanceof Error ? e.message : "Erro inesperado" };
  }
}
