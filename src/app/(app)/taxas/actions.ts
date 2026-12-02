"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { todayISO } from "@/lib/format";
import { requireMember } from "@/lib/supabase/server";

export async function markTableChecked(tableId: string, note?: string) {
  const { supabase, email } = await requireMember();
  const today = todayISO();
  const { error } = await supabase.from("fee_tables").update({ last_checked_at: today }).eq("id", tableId);
  if (error) throw new Error(error.message);
  await supabase.from("fee_table_checks").insert({
    fee_table_id: tableId,
    checked_at: today,
    checked_by: email,
    note: note || "Conferida na página oficial, sem mudanças",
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
    if (i > 0 && tiers[i - 1].price_max !== null && tiers[i - 1].price_max! >= t.price_min) {
      return { ok: false, error: `Faixas ${i} e ${i + 1} se sobrepõem.` };
    }
  }
  if (tiers[0].price_min > 0) return { ok: false, error: "A primeira faixa deve começar em R$ 0,00." };

  const { supabase } = await requireMember();
  const { error } = await supabase.rpc("create_fee_table_version", {
    p_marketplace: v.marketplace,
    p_variant: v.variant,
    p_valid_from: v.valid_from,
    p_last_checked_at: v.last_checked_at,
    p_source_urls: v.source_urls,
    p_is_estimate: v.is_estimate,
    p_notes: v.notes,
    p_params: v.params,
    p_tiers: tiers,
  });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
