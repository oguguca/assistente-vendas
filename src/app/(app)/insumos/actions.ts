"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { dbMessage, one, sql } from "@/lib/db";
import { attempt, bool, num, optStr, str, type ActionResult } from "@/lib/form";
import { readPhoto, saveSupplyPhoto } from "@/lib/photos";

function readSupply(f: FormData) {
  const name = str(f, "name");
  if (!name) throw new Error("Informe o nome do insumo.");
  const kind = str(f, "kind");
  if (kind !== "producao" && kind !== "embalagem") throw new Error("Escolha o tipo do insumo.");
  const unit = str(f, "unit");
  if (!unit) throw new Error("Informe a unidade (ex.: folha, ml, un, m).");
  let url = optStr(f, "purchase_url");
  if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (url) {
    try {
      new URL(url);
    } catch {
      throw new Error("O link de compra não parece um endereço válido.");
    }
  }
  return [
    name,
    kind,
    unit,
    num(f, "price_paid", "Preço pago", { min: 0 }),
    num(f, "qty_purchased", "Quantidade comprada", { min: 0.0001 }),
    num(f, "stock", "Estoque atual", { fallback: 0 }),
    num(f, "min_stock", "Estoque mínimo", { min: 0, fallback: 0 }),
    bool(f, "is_example"),
    optStr(f, "notes"),
    url,
  ];
}

export async function saveSupply(id: string | null, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  const res = await attempt(async () => {
    const v = readSupply(f);
    const photo = await readPhoto(f);
    let supplyId = id;
    if (id) {
      await sql(
        `update supplies set name=$2, kind=$3, unit=$4, price_paid=$5, qty_purchased=$6, stock=$7, min_stock=$8,
                is_example=$9, notes=$10, purchase_url=$11 where id=$1`,
        [id, ...v],
      );
    } else {
      const row = await one<{ id: string }>(
        `insert into supplies (name, kind, unit, price_paid, qty_purchased, stock, min_stock, is_example, notes, purchase_url)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        v,
      );
      supplyId = row!.id;
    }
    if (photo && supplyId) await saveSupplyPhoto(supplyId, photo);
    revalidatePath("/", "layout");
    return "Insumo salvo.";
  });
  if (res.ok && !id) redirect("/insumos");
  return res;
}

export async function registerPurchase(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const price = num(f, "price_paid", "Valor pago", { min: 0 });
    const qty = num(f, "qty_purchased", "Quantidade", { min: 0.0001 });
    await sql("select register_supply_purchase($1, $2, $3)", [id, price, qty]);
    revalidatePath("/", "layout");
    return "Compra registrada: custo por unidade atualizado e estoque somado.";
  });
}

export async function deleteSupply(id: string): Promise<ActionResult> {
  await requireUser();
  try {
    const used = await sql<{ name: string }>(
      "select distinct p.name from product_supplies ps join products p on p.id = ps.product_id where ps.supply_id = $1 order by p.name",
      [id],
    );
    if (used.length) {
      return { ok: false, error: `Este insumo está na ficha técnica de: ${used.map((u) => u.name).join(", ")}. Tire de lá primeiro.` };
    }
    await sql("delete from supplies where id = $1", [id]);
  } catch (e) {
    return { ok: false, error: dbMessage(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
