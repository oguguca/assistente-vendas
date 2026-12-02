"use server";

import { revalidatePath } from "next/cache";
import { attempt, bool, num, optStr, str, type ActionResult } from "@/lib/form";
import { requireMember } from "@/lib/supabase/server";

export async function saveSettings(_prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const taxMode = str(f, "tax_mode");
    if (taxMode !== "percent" && taxMode !== "mei_fixed") throw new Error("Escolha o tipo de imposto.");
    const ending = str(f, "price_ending");
    if (ending !== "90" && ending !== "99") throw new Error("Escolha o final do preço.");
    const sellerType = str(f, "shopee_seller_type");
    if (sellerType !== "cnpj" && sellerType !== "cpf") throw new Error("Escolha o tipo de vendedor na Shopee.");
    const zeroStart = optStr(f, "tiktok_zero_commission_start");
    const zeroEnd = optStr(f, "tiktok_zero_commission_end");
    if ((zeroStart && !zeroEnd) || (!zeroStart && zeroEnd)) throw new Error("Informe início e fim do período de comissão zero.");
    if (zeroStart && zeroEnd && zeroEnd < zeroStart) throw new Error("O fim da comissão zero é antes do início.");

    const pct = (name: string, label: string) => num(f, name, label, { min: 0, max: 99, fallback: 0 });
    const data = {
      tax_mode: taxMode,
      tax_percent: pct("tax_percent", "Imposto %"),
      mei_monthly: num(f, "mei_monthly", "Valor mensal do MEI", { min: 0, fallback: 0 }),
      estimated_orders_month: Math.max(1, Math.trunc(num(f, "estimated_orders_month", "Pedidos estimados por mês", { min: 1 }))),
      desired_margin_pct: pct("desired_margin_pct", "Margem desejada"),
      hourly_rate: num(f, "hourly_rate", "Valor da hora", { min: 0 }),
      returns_reserve_pct: pct("returns_reserve_pct", "Reserva para devoluções"),
      safety_margin_pct: pct("safety_margin_pct", "Margem de segurança"),
      price_ending: ending,
      low_margin_kit_pct: pct("low_margin_kit_pct", "Limite para sugerir kit"),
      diff_alert_abs: num(f, "diff_alert_abs", "Diferença em R$", { min: 0 }),
      diff_alert_pct: pct("diff_alert_pct", "Diferença em %"),
      fee_check_max_days: Math.max(1, Math.trunc(num(f, "fee_check_max_days", "Dias para conferir taxas", { min: 1 }))),
      shopee_seller_type: sellerType,
      shopee_cpf_high_volume: bool(f, "shopee_cpf_high_volume"),
      shopee_affiliate_pct: pct("shopee_affiliate_pct", "Afiliados Shopee"),
      tiktok_affiliate_pct: pct("tiktok_affiliate_pct", "Afiliados TikTok"),
      tiktok_zero_commission_start: zeroStart,
      tiktok_zero_commission_end: zeroEnd,
    };
    const total = data.desired_margin_pct + data.safety_margin_pct + (data.tax_mode === "percent" ? data.tax_percent : 0);
    if (total >= 80) throw new Error("Margem + margem de segurança + imposto passam de 80%: nenhum preço fecha a conta.");

    const { supabase } = await requireMember();
    const { error } = await supabase.from("settings").update(data).eq("id", 1);
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    return "Configurações salvas. Os preços sugeridos já foram recalculados.";
  });
}

export async function addFixedCost(_prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const name = str(f, "name");
    if (!name) throw new Error("Informe o nome do custo.");
    const amount = num(f, "monthly_amount", "Valor mensal", { min: 0 });
    const { supabase } = await requireMember();
    const { error } = await supabase.from("fixed_costs").insert({ name, monthly_amount: amount });
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    return "Custo fixo adicionado.";
  });
}

export async function deleteFixedCost(id: string) {
  const { supabase } = await requireMember();
  const { error } = await supabase.from("fixed_costs").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
