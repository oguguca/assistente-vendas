"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { attempt, num, optStr, str, type ActionResult } from "@/lib/form";
import { autoMap, findHeaderRow, IMPORT_FIELDS, rowsToOrders, type Mapping } from "@/lib/orders/import";
import { readSpreadsheet } from "@/lib/orders/parse-file";
import type { NormalizedOrder, OrderStatus } from "@/lib/orders/types";
import { upsertOrders } from "@/lib/orders/upsert";
import { requireMember } from "@/lib/supabase/server";
import type { Marketplace } from "@/lib/types";

const MARKETS: Marketplace[] = ["shopee", "tiktok", "mercadolivre"];
const STATUSES: OrderStatus[] = ["a_produzir", "produzido", "enviado", "entregue", "devolvido", "cancelado"];

export async function changeOrderStatus(orderId: string, status: OrderStatus) {
  if (!STATUSES.includes(status)) throw new Error("Status inválido");
  const { supabase } = await requireMember();
  const { error } = await supabase.rpc("set_order_status", { p_order_id: orderId, p_status: status });
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function produceStock(productId: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const qty = Math.trunc(num(f, "qty", "Quantidade", { min: 1 }));
    const { supabase } = await requireMember();
    const { error } = await supabase.rpc("produce_stock", { p_product_id: productId, p_qty: qty });
    if (error) throw new Error(error.message);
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
    await requireMember();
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
    const { supabase } = await requireMember();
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
    const summary = await upsertOrders(supabase, orders, "import", { applyStock: form.get("applyStock") === "on" });
    const flagged = await afterOrdersChanged(summary.orderIds);
    revalidatePath("/", "layout");
    return { ok: true, created: summary.created, updated: summary.updated, unmatchedSkus: summary.unmatchedSkus, skipped, flagged };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro na importação." };
  }
}

/** Gancho executado depois que pedidos são gravados (a conciliação é ligada aqui). */
async function afterOrdersChanged(orderIds: string[]): Promise<number> {
  void orderIds;
  return 0;
}

export async function createManualOrder(_prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  let id: string | null = null;
  const res = await attempt(async () => {
    const { supabase } = await requireMember();
    const marketplace = str(f, "marketplace") as Marketplace;
    if (!MARKETS.includes(marketplace)) throw new Error("Escolha o marketplace.");
    const external_id = str(f, "external_id");
    if (!external_id) throw new Error("Informe o número do pedido.");
    const date = str(f, "order_date");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Informe a data do pedido.");
    const productId = str(f, "product_id");
    const { data: product } = await supabase.from("products").select("sku, name").eq("id", productId).maybeSingle();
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
    const summary = await upsertOrders(supabase, [order], "import");
    await supabase.from("orders").update({ source: "manual" }).eq("id", summary.orderIds[0]);
    await afterOrdersChanged(summary.orderIds);
    id = summary.orderIds[0];
    revalidatePath("/", "layout");
  });
  if (res.ok && id) redirect(`/pedidos/${id}`);
  return res;
}

export async function saveOrderNotes(orderId: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { supabase } = await requireMember();
    const { error } = await supabase.from("orders").update({ notes: optStr(f, "notes") }).eq("id", orderId);
    if (error) throw new Error(error.message);
    revalidatePath(`/pedidos/${orderId}`);
    return "Observação salva.";
  });
}
