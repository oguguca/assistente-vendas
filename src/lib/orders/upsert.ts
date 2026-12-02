import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Marketplace } from "../types";
import type { NormalizedOrder, OrderStatus } from "./types";

export interface UpsertSummary {
  created: number;
  updated: number;
  unmatchedSkus: string[];
  orderIds: string[];
}

interface ProductRef {
  id: string;
  sku: string;
}
interface ListingRef {
  product_id: string;
  marketplace: Marketplace;
  external_sku: string | null;
  external_item_id: string | null;
}

const SHIPPED: OrderStatus[] = ["enviado", "entregue"];
const CLOSED: OrderStatus[] = ["cancelado", "devolvido"];

function matcher(products: ProductRef[], listings: ListingRef[]) {
  const bySku = new Map(products.map((p) => [p.sku.toUpperCase(), p.id]));
  return (marketplace: Marketplace, sku: string | null, itemId: string | null): string | null => {
    if (itemId) {
      const l = listings.find((x) => x.marketplace === marketplace && x.external_item_id === itemId);
      if (l) return l.product_id;
    }
    if (sku) {
      const s = sku.trim().toUpperCase();
      const l = listings.find((x) => x.marketplace === marketplace && x.external_sku?.toUpperCase() === s);
      if (l) return l.product_id;
      return bySku.get(s) ?? null;
    }
    return null;
  };
}

/**
 * Grava pedidos vindos das APIs ou de relatórios.
 * - Pedido novo já enviado/entregue/cancelado (histórico): entra sem mexer no estoque,
 *   a menos que applyStock = true.
 * - Pedido existente: atualiza valores e taxas reais; se o marketplace informar envio,
 *   aplica a baixa de estoque pelo set_order_status.
 */
export async function upsertOrders(
  db: SupabaseClient,
  orders: NormalizedOrder[],
  source: "api" | "import",
  opts: { applyStock?: boolean } = {},
): Promise<UpsertSummary> {
  const [{ data: products, error: e1 }, { data: listings, error: e2 }] = await Promise.all([
    db.from("products").select("id, sku"),
    db.from("product_listings").select("product_id, marketplace, external_sku, external_item_id"),
  ]);
  if (e1 || e2) throw new Error((e1 ?? e2)!.message);
  const match = matcher((products ?? []) as ProductRef[], (listings ?? []) as ListingRef[]);
  const summary: UpsertSummary = { created: 0, updated: 0, unmatchedSkus: [], orderIds: [] };
  const now = new Date().toISOString();

  for (const o of orders) {
    const items = o.items.map((it) => ({
      product_id: match(o.marketplace, it.sku, it.external_item_id),
      external_item_id: it.external_item_id,
      sku: it.sku,
      title: it.title,
      qty: it.qty,
      unit_price: it.unit_price,
    }));
    for (const it of items) {
      if (!it.product_id) summary.unmatchedSkus.push(it.sku ?? it.external_item_id ?? it.title ?? "?");
    }

    const values = {
      marketplace: o.marketplace,
      external_id: o.external_id,
      order_date: o.order_date,
      buyer_name: o.buyer_name,
      items_total: o.items_total,
      seller_discount: o.seller_discount,
      fee_actual: o.fee_actual,
      fee_actual_detail: o.fee_actual_detail,
      shipping_seller_actual: o.shipping_seller_actual,
      net_received: o.net_received,
      source,
      raw: o.raw,
      synced_at: now,
    };

    const { data: existing } = await db
      .from("orders")
      .select("id, status, stock_shipped")
      .eq("marketplace", o.marketplace)
      .eq("external_id", o.external_id)
      .maybeSingle();

    let orderId: string;
    if (existing) {
      orderId = existing.id;
      // Não apaga taxa real já conhecida se o novo arquivo não trouxer a coluna.
      const patch = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== undefined));
      const { error } = await db.from("orders").update(patch).eq("id", orderId);
      if (error) throw new Error(`Pedido ${o.external_id}: ${error.message}`);
      if (items.length) {
        await db.from("order_items").delete().eq("order_id", orderId);
        const { error: ei } = await db.from("order_items").insert(items.map((it) => ({ ...it, order_id: orderId })));
        if (ei) throw new Error(`Itens do pedido ${o.external_id}: ${ei.message}`);
      }
      if (o.status && o.status !== existing.status) {
        if (SHIPPED.includes(o.status) && !existing.stock_shipped && !CLOSED.includes(existing.status)) {
          const { error: es } = await db.rpc("set_order_status", { p_order_id: orderId, p_status: o.status });
          if (es) throw new Error(es.message);
        } else if (CLOSED.includes(o.status) || SHIPPED.includes(o.status)) {
          await db.from("orders").update({ status: o.status }).eq("id", orderId);
        }
      }
      summary.updated++;
    } else {
      const status = o.status ?? "a_produzir";
      const historical = !opts.applyStock && (SHIPPED.includes(status) || CLOSED.includes(status));
      const { data: row, error } = await db
        .from("orders")
        .insert({
          ...values,
          status: opts.applyStock && SHIPPED.includes(status) ? "a_produzir" : status,
          stock_produced: historical,
          stock_shipped: historical,
        })
        .select("id")
        .single();
      if (error) throw new Error(`Pedido ${o.external_id}: ${error.message}`);
      orderId = row.id;
      if (items.length) {
        const { error: ei } = await db.from("order_items").insert(items.map((it) => ({ ...it, order_id: orderId })));
        if (ei) throw new Error(`Itens do pedido ${o.external_id}: ${ei.message}`);
      }
      if (opts.applyStock && SHIPPED.includes(status)) {
        const { error: es } = await db.rpc("set_order_status", { p_order_id: orderId, p_status: status });
        if (es) throw new Error(es.message);
      }
      summary.created++;
    }
    summary.orderIds.push(orderId);
  }
  summary.unmatchedSkus = [...new Set(summary.unmatchedSkus)];
  return summary;
}
