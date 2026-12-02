"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { attempt, bool, num, optStr, str, type ActionResult } from "@/lib/form";
import { requireMember } from "@/lib/supabase/server";

function readSupply(f: FormData) {
  const name = str(f, "name");
  if (!name) throw new Error("Informe o nome do insumo.");
  const kind = str(f, "kind");
  if (kind !== "producao" && kind !== "embalagem") throw new Error("Escolha o tipo do insumo.");
  const unit = str(f, "unit");
  if (!unit) throw new Error("Informe a unidade (ex.: folha, ml, un, m).");
  return {
    name,
    kind,
    unit,
    price_paid: num(f, "price_paid", "Preço pago", { min: 0 }),
    qty_purchased: num(f, "qty_purchased", "Quantidade comprada", { min: 0.0001 }),
    stock: num(f, "stock", "Estoque atual", { fallback: 0 }),
    min_stock: num(f, "min_stock", "Estoque mínimo", { min: 0, fallback: 0 }),
    is_example: bool(f, "is_example"),
    notes: optStr(f, "notes"),
  };
}

export async function saveSupply(id: string | null, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  let created = false;
  const res = await attempt(async () => {
    const { supabase } = await requireMember();
    const data = readSupply(f);
    const { error } = id
      ? await supabase.from("supplies").update(data).eq("id", id)
      : await supabase.from("supplies").insert(data);
    if (error) throw new Error(error.message);
    created = !id;
    revalidatePath("/", "layout");
    return "Insumo salvo.";
  });
  if (res.ok && created) redirect("/insumos");
  return res;
}

export async function registerPurchase(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { supabase } = await requireMember();
    const price = num(f, "price_paid", "Valor pago", { min: 0 });
    const qty = num(f, "qty_purchased", "Quantidade", { min: 0.0001 });
    const { error } = await supabase.rpc("register_supply_purchase", { p_supply_id: id, p_price: price, p_qty: qty });
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    return "Compra registrada: custo por unidade atualizado e estoque somado.";
  });
}

export async function deleteSupply(id: string) {
  const { supabase } = await requireMember();
  const { error } = await supabase.from("supplies").delete().eq("id", id);
  if (error) {
    throw new Error(
      error.code === "23503"
        ? "Este insumo está em uma ficha técnica. Remova-o dos produtos antes de excluir."
        : error.message,
    );
  }
  revalidatePath("/", "layout");
  redirect("/insumos");
}
