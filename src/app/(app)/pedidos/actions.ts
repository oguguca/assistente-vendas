"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { one, sql } from "@/lib/db";
import { attempt, num, optStr, str, type ActionResult } from "@/lib/form";
import { autoMap, findHeaderRow, IMPORT_FIELDS, rowsToOrders, type Mapping } from "@/lib/orders/import";
import { readSpreadsheet } from "@/lib/orders/parse-file";
import type { NormalizedOrder, OrderStatus } from "@/lib/orders/types";
import { afterOrdersChanged } from "@/lib/orders/after";
import { upsertOrders } from "@/lib/orders/upsert";
import type { Marketplace } from "@/lib/types";

const MARKETS: Marketplace[] = ["shopee", "tiktok", "mercadolivre"];
const STATUSES: OrderStatus[] = ["a_produzir", "produzido", "enviado", "entregue", "devolvido", "cancelado"];

export async function changeOrderStatus(orderId: string, status: OrderStatus) {
  if (!STATUSES.includes(status)) throw new Error("Status inválido");
  const user = await requireUser();
  await sql("select set_order_status($1, $2, $3)", [orderId, status, user.id]);
  revalidatePath("/", "layout");
}

export async function produceStock(productId: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  const user = await requireUser();
  return attempt(async () => {
    const qty = Math.trunc(num(f, "qty", "Quantidade", { min: 1 }));
    await sql("select produce_stock($1, $2, $3)", [productId, qty, user.id]);
    revalidatePath("/", "layout");
    return `${qty} unidade(s) produzida(s): insumos baixados e estoque somado.`;
  });
}

export interface PreviewResult {
  ok: boolean;
  error?: string;
  headers?: string[];
  sample?: string[][];
  headerRow?: number;
  mapping?: Mapping;
  totalRows?: number;
}

export async function previewImport(form: FormData): Promise<PreviewResult> {
  try {
    await requireUser();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Escolha um arquivo." };
    const rows = await readSpreadsheet(file);
    const headerRow = findHeaderRow(rows);
    const headers = (rows[headerRow] ?? []).map((h) => String(h ?? ""));
    const show = (v: unknown) => (v instanceof Date ? v.toISOString() : String(v ?? ""));
    return {
      ok: true,
      headers,
      headerRow,
      mapping: autoMap(headers),
      sample: rows.slice(headerRow + 1, headerRow + 6).map((r) => headers.map((_, i) => show(r[i]))),
      totalRows: Math.max(0, rows.length - headerRow - 1),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Não foi possível ler o arquivo." };
  }
}

export interface ImportSummary {
  ok: boolean;
  error?: string;
  created?: number;
  updated?: number;
  unmatchedSkus?: string[];
  skipped?: { line: number; reason: string }[];
  flagged?: number;
}

export async function confirmImport(form: FormData): Promise<ImportSummary> {
  try {
    const user = await requireUser();
    const file = form.get("file");
    const marketplace = String(form.get("marketplace")) as Marketplace;
    if (!MARKETS.includes(marketplace)) return { ok: false, error: "Escolha o marketplace." };
    if (!(file instanceof File)) return { ok: false, error: "Arquivo não encontrado." };
    const mapping = JSON.parse(String(form.get("mapping") ?? "{}")) as Mapping;
    for (const k of Object.keys(mapping)) {
      if (!IMPORT_FIELDS.some((f) => f.key === k)) return { ok: false, error: "Mapeamento inválido." };
    }
    const headerRow = Number(form.get("headerRow") ?? 0);
    const rows = await readSpreadsheet(file);
    const { orders, skipped } = rowsToOrders(marketplace, rows, headerRow, mapping);
    if (orders.length === 0) return { ok: false, error: "Nenhum pedido encontrado com esse mapeamento.", skipped };
    const summary = await upsertOrders(orders, "import", user.id, { applyStock: form.get("applyStock") === "on" });
    const flagged = await afterOrdersChanged(summary.orderIds);
    revalidatePath("/", "layout");
    return { ok: true, created: summary.created, updated: summary.updated, unmatchedSkus: summary.unmatchedSkus, skipped, flagged };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro na importação." };
  }
}

export async function createManualOrder(_prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  let id: string | null = null;
  const user = await requireUser();
  const res = await attempt(async () => {
    const marketplace = str(f, "marketplace") as Marketplace;
    if (!MARKETS.includes(marketplace)) throw new Error("Escolha o marketplace.");
    const external_id = str(f, "external_id");
    if (!external_id) throw new Error("Informe o número do pedido.");
    const date = str(f, "order_date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Informe a data do pedido.");
    const productId = str(f, "product_id");
    const product = /^[0-9a-f-]{36}$/i.test(productId)
      ? await one<{ sku: string; name: string }>("select sku, name from products where id = $1", [productId])
      : null;
    if (!product) throw new Error("Escolha o produto.");
    const qty = Math.trunc(num(f, "qty", "Quantidade", { min: 1 }));
    const unit = num(f, "unit_price", "Preço unitário", { min: 0.01 });
    const feeRaw = optStr(f, "fee_actual");
    const shipRaw = optStr(f, "shipping_seller_actual");
    const order: NormalizedOrder = {
      marketplace,
      external_id,
      order_date: new Date(`${date}T12:00:00-03:00`).toISOString(),
      status: "a_produzir",
      buyer_name: optStr(f, "buyer_name"),
      items: [{ sku: product.sku, external_item_id: null, title: product.name, qty, unit_price: unit }],
      items_total: Math.round(unit * qty * 100) / 100,
      seller_discount: 0,
      fee_actual: feeRaw ? num(f, "fee_actual", "Taxa cobrada", { min: 0 }) : null,
      fee_actual_detail: null,
      shipping_seller_actual: shipRaw ? num(f, "shipping_seller_actual", "Frete pago", { min: 0 }) : null,
      net_received: null,
      raw: null,
    };
    const summary = await upsertOrders([order], "manual", user.id);
    await afterOrdersChanged(summary.orderIds);
    id = summary.orderIds[0];
    revalidatePath("/", "layout");
  });
  if (res.ok && id) redirect(`/pedidos/${id}`);
  return res;
}

export async function saveOrderNotes(orderId: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    await sql("update orders set notes = $2 where id = $1", [orderId, optStr(f, "notes")]);
    revalidatePath(`/pedidos/${orderId}`);
    return "Observação salva.";
  });
}

/** Corrige os valores de um pedido (data, comprador, taxas reais, frete, valor recebido) e refaz a conciliação. */
export async function updateOrder(orderId: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const date = str(f, "order_date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Informe a data do pedido.");
    const opt = (name: string, label: string) => (optStr(f, name) === null ? null : num(f, name, label, { min: 0 }));
    await sql(
      `update orders set order_date = $2, buyer_name = $3, fee_actual = $4, shipping_seller_actual = $5, net_received = $6
        where id = $1`,
      [
        orderId,
        new Date(`${date}T12:00:00-03:00`).toISOString(),
        optStr(f, "buyer_name"),
        opt("fee_actual", "Taxa cobrada"),
        opt("shipping_seller_actual", "Frete pago"),
        opt("net_received", "Valor recebido"),
      ],
    );
    await afterOrdersChanged([orderId]);
    revalidatePath("/", "layout");
    return "Pedido atualizado e conciliação refeita.";
  });
}

export async function deleteOrder(orderId: string): Promise<ActionResult> {
  await requireUser();
  try {
    await sql("delete from orders where id = $1", [orderId]);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro ao excluir" };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
