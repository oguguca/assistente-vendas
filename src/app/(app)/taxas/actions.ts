"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { dbMessage, sql, tx } from "@/lib/db";
import { todayISO } from "@/lib/format";

export async function markTableChecked(tableId: string, note?: string) {
  const user = await requireUser();
  const today = todayISO();
  await tx(async (c) => {
    await c.query("update fee_tables set last_checked_at = $2 where id = $1", [tableId, today]);
    await c.query("insert into fee_table_checks (fee_table_id, checked_at, checked_by, note) values ($1, $2, $3, $4)", [
      tableId,
      today,
      user.email,
      note || "Conferida na página oficial, sem mudanças",
    ]);
  });
  revalidatePath("/", "layout");
}

const pct = z.number().min(0).max(99.999);
const money = z.number().min(0);

const tierSchema = z.object({
  label: z.string().trim().max(120).nullable(),
  price_min: money,
  price_max: money.nullable(),
  commission_pct: pct,
  fixed_fee: money,
  additional_pct: pct,
  additional_cap: money.nullable(),
  additional_label: z.string().trim().max(120).nullable(),
});

const versionSchema = z.object({
  marketplace: z.enum(["shopee", "tiktok", "mercadolivre"]),
  variant: z.string().trim().min(1),
  valid_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data de vigência inválida"),
  last_checked_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data de conferência inválida"),
  source_urls: z.array(z.string().url("Link da fonte inválido")).min(1, "Informe ao menos um link oficial"),
  is_estimate: z.boolean(),
  notes: z.string().trim().max(2000).nullable(),
  params: z.record(z.string(), z.union([z.number(), z.string()])),
  tiers: z.array(tierSchema).min(1, "Informe ao menos uma faixa"),
});

export type NewVersionInput = z.infer<typeof versionSchema>;

export async function createFeeVersion(input: NewVersionInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await requireUser();
  const parsed = versionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const v = parsed.data;

  const tiers = [...v.tiers].sort((a, b) => a.price_min - b.price_min);
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (t.price_max !== null && t.price_max < t.price_min) {
      return { ok: false, error: `Faixa ${i + 1}: preço máximo menor que o mínimo.` };
    }
    if (i > 0 && tiers[i - 1].price_min === t.price_min) {
      return { ok: false, error: "Duas faixas começam no mesmo preço." };
    }
    const prevMax = i > 0 ? tiers[i - 1].price_max : null;
    if (prevMax !== null && prevMax >= t.price_min) {
      return { ok: false, error: `Faixas ${i} e ${i + 1} se sobrepõem.` };
    }
  }
  if (tiers[0].price_min > 0) return { ok: false, error: "A primeira faixa deve começar em R$ 0,00." };

  try {
    await sql("select create_fee_table_version($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [
      v.marketplace,
      v.variant,
      v.valid_from,
      v.last_checked_at,
      v.source_urls,
      v.is_estimate,
      v.notes,
      JSON.stringify(v.params),
      JSON.stringify(tiers),
      user.email,
    ]);
  } catch (e) {
    return { ok: false, error: dbMessage(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
