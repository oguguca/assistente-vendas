"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth";
import { sql, tx } from "@/lib/db";
import { attempt, bool, num, optStr, str, type ActionResult } from "@/lib/form";

export async function saveSettings(_prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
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
    const data: Record<string, unknown> = {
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
    const total =
      Number(data.desired_margin_pct) + Number(data.safety_margin_pct) + (taxMode === "percent" ? Number(data.tax_percent) : 0);
    if (total >= 80) throw new Error("Margem + margem de segurança + imposto passam de 80%: nenhum preço fecha a conta.");

    const keys = Object.keys(data);
    await sql(`update settings set ${keys.map((k, i) => `${k} = $${i + 1}`).join(", ")} where id = 1`, Object.values(data));
    revalidatePath("/", "layout");
    return "Configurações salvas. Os preços sugeridos já foram recalculados.";
  });
}

export async function addFixedCost(_prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const name = str(f, "name");
    if (!name) throw new Error("Informe o nome do custo.");
    const amount = num(f, "monthly_amount", "Valor mensal", { min: 0 });
    await sql("insert into fixed_costs (name, monthly_amount) values ($1, $2)", [name, amount]);
    revalidatePath("/", "layout");
    return "Custo fixo adicionado.";
  });
}

export async function updateFixedCost(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const name = str(f, "name");
    if (!name) throw new Error("Informe o nome do custo.");
    const amount = num(f, "monthly_amount", "Valor mensal", { min: 0 });
    await sql("update fixed_costs set name = $2, monthly_amount = $3, is_example = false where id = $1", [id, name, amount]);
    revalidatePath("/", "layout");
    return "Salvo.";
  });
}

export async function deleteFixedCost(id: string): Promise<ActionResult> {
  await requireUser();
  await sql("delete from fixed_costs where id = $1", [id]);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Remove produtos, insumos e custos marcados como exemplo (o que estiver em uso por itens reais fica). */
export async function clearExampleData(): Promise<ActionResult> {
  try {
    await requireAdmin();
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  return attempt(async () => {
    const msg = await tx(async (c) => {
      const kits = await c.query("delete from products where is_example and is_kit and id not in (select kit_id from kit_items k join products p on p.id = k.product_id where not p.is_example)");
      const prods = await c.query("delete from products where is_example and not is_kit and id not in (select product_id from kit_items)");
      const sups = await c.query("delete from supplies where is_example and id not in (select supply_id from product_supplies)");
      const costs = await c.query("delete from fixed_costs where is_example");
      return `Removidos: ${(kits.rowCount ?? 0) + (prods.rowCount ?? 0)} produto(s)/kit(s), ${sups.rowCount ?? 0} insumo(s) e ${costs.rowCount ?? 0} custo(s) fixo(s) de exemplo.`;
    });
    revalidatePath("/", "layout");
    return msg;
  });
}
