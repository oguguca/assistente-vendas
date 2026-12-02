import "server-only";
import { sql, tx } from "../db";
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
 * Grava pedidos vindos das APIs ou de relatórios (um pedido por transação).
 * - Pedido novo já enviado/entregue/cancelado (histórico): entra sem mexer no estoque,
 *   a menos que applyStock = true.
 * - Pedido existente: atualiza valores e taxas reais; se o marketplace informar envio,
 *   aplica a baixa de estoque pelo set_order_status.
 */
export async function upsertOrders(
  orders: NormalizedOrder[],
  source: "api" | "import" | "manual",
  actor: string,
  opts: { applyStock?: boolean } = {},
): Promise<UpsertSummary> {
  const [products, listings] = await Promise.all([
    sql<ProductRef & Record<string, unknown>>("select id, sku from products"),
    sql<ListingRef & Record<string, unknown>>("select product_id, marketplace, external_sku, external_item_id from product_listings"),
  ]);
  const match = matcher(products, listings);
  const summary: UpsertSummary = { created: 0, updated: 0, unmatchedSkus: [], orderIds: [] };

  for (const o of orders) {
    const items = o.items.map((it) => ({ ...it, product_id: match(o.marketplace, it.sku, it.external_item_id) }));
    for (const it of items) {
      if (!it.product_id) summary.unmatchedSkus.push(it.sku ?? it.external_item_id ?? it.title ?? "?");
    }

    const id = await tx(async (c) => {
      const { rows } = await c.query<{ id: string; status: OrderStatus; stock_shipped: boolean }>(
        "select id, status, stock_shipped from orders where marketplace = $1 and external_id = $2 for update",
        [o.marketplace, o.external_id],
      );
      const existing = rows[0];
      let orderId: string;

      if (existing) {
        orderId = existing.id;
        // coalesce: não apaga taxa real já conhecida se o novo arquivo não trouxer a coluna.
        await c.query(
          `update orders set
             order_date = $2, buyer_name = coalesce($3, buyer_name), items_total = $4, seller_discount = $5,
             fee_actual = coalesce($6, fee_actual), fee_actual_detail = coalesce($7, fee_actual_detail),
             shipping_seller_actual = coalesce($8, shipping_seller_actual), net_received = coalesce($9, net_received),
             raw = coalesce($10, raw), synced_at = now()
           where id = $1`,
          [orderId, o.order_date, o.buyer_name, o.items_total, o.seller_discount, o.fee_actual,
           o.fee_actual_detail ? JSON.stringify(o.fee_actual_detail) : null, o.shipping_seller_actual, o.net_received,
           o.raw ? JSON.stringify(o.raw) : null],
        );
        if (items.length) await c.query("delete from order_items where order_id = $1", [orderId]);
        summary.updated++;
      } else {
        const status = o.status ?? "a_produzir";
        const historical = !opts.applyStock && (SHIPPED.includes(status) || CLOSED.includes(status));
        const { rows: ins } = await c.query<{ id: string }>(
          `insert into orders (marketplace, external_id, order_date, status, buyer_name, items_total, seller_discount,
                               fee_actual, fee_actual_detail, shipping_seller_actual, net_received, source, raw,
                               stock_produced, stock_shipped, synced_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14, now())
           returning id`,
          [o.marketplace, o.external_id, o.order_date, opts.applyStock && SHIPPED.includes(status) ? "a_produzir" : status,
           o.buyer_name, o.items_total, o.seller_discount, o.fee_actual,
           o.fee_actual_detail ? JSON.stringify(o.fee_actual_detail) : null, o.shipping_seller_actual, o.net_received,
           source, o.raw ? JSON.stringify(o.raw) : null, historical],
        );
        orderId = ins[0].id;
        summary.created++;
      }

      for (const it of items) {
        await c.query(
          `insert into order_items (order_id, product_id, external_item_id, sku, title, qty, unit_price)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [orderId, it.product_id, it.external_item_id, it.sku, it.title, it.qty, it.unit_price],
        );
      }

      // Status informado pelo marketplace
      if (o.status) {
        if (existing && o.status !== existing.status) {
          if (SHIPPED.includes(o.status) && !existing.stock_shipped && !CLOSED.includes(existing.status)) {
            await c.query("select set_order_status($1, $2, $3)", [orderId, o.status, actor]);
          } else if (CLOSED.includes(o.status) || SHIPPED.includes(o.status)) {
            await c.query("update orders set status = $2 where id = $1", [orderId, o.status]);
          }
        } else if (!existing && opts.applyStock && SHIPPED.includes(o.status)) {
          await c.query("select set_order_status($1, $2, $3)", [orderId, o.status, actor]);
        }
      }
      return orderId;
    });
    summary.orderIds.push(id);
  }
  summary.unmatchedSkus = [...new Set(summary.unmatchedSkus)];
  return summary;
}
