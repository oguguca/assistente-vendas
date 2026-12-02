import { round2 } from "../format";
import type { NormalizedOrder, OrderStatus } from "../orders/types";

/** Partes do pedido do Mercado Livre (GET /orders/search) usadas pelo sistema. */
export interface MlOrder {
  id: number | string;
  date_created: string;
  status: string;
  total_amount?: number;
  buyer?: { nickname?: string };
  shipping?: { id?: number | string | null };
  order_items: {
    item: { id: string; title?: string; seller_sku?: string | null; seller_custom_field?: string | null };
    quantity: number;
    unit_price: number;
    /** Tarifa de venda cobrada pelo ML (por unidade). */
    sale_fee?: number | null;
  }[];
}

export interface MlShipmentCosts {
  senders?: { user_id?: number | string; cost?: number }[];
}

const SHIPMENT_STATUS: Record<string, OrderStatus> = {
  shipped: "enviado",
  delivered: "entregue",
  not_delivered: "devolvido",
  cancelled: "cancelado",
};

export function mlOrderToNormalized(
  o: MlOrder,
  opts: { sellerId?: string | null; shipmentCosts?: MlShipmentCosts | null; shipmentStatus?: string | null } = {},
): NormalizedOrder {
  const items = o.order_items.map((it) => ({
    sku: it.item.seller_sku ?? it.item.seller_custom_field ?? null,
    external_item_id: it.item.id,
    title: it.item.title ?? null,
    qty: it.quantity,
    unit_price: round2(it.unit_price),
  }));
  const fees = o.order_items.map((it) => (typeof it.sale_fee === "number" ? it.sale_fee * it.quantity : null));
  const feeKnown = fees.every((f) => f !== null);
  const feeTotal = feeKnown ? round2(fees.reduce<number>((s, f) => s + (f ?? 0), 0)) : null;

  let shipping: number | null = null;
  if (opts.shipmentCosts?.senders) {
    const mine = opts.shipmentCosts.senders.filter((s) => !opts.sellerId || String(s.user_id) === String(opts.sellerId));
    shipping = round2((mine.length ? mine : opts.shipmentCosts.senders).reduce((s, x) => s + (x.cost ?? 0), 0));
  }

  let status: OrderStatus | null = o.status === "cancelled" ? "cancelado" : null;
  if (!status && opts.shipmentStatus) status = SHIPMENT_STATUS[opts.shipmentStatus] ?? null;
  if (!status && o.status === "paid") status = "a_produzir";

  const itemsTotal = round2(items.reduce((s, it) => s + it.unit_price * it.qty, 0));
  return {
    marketplace: "mercadolivre",
    external_id: String(o.id),
    order_date: new Date(o.date_created).toISOString(),
    status,
    buyer_name: o.buyer?.nickname ?? null,
    items,
    items_total: itemsTotal,
    seller_discount: 0,
    fee_actual: feeTotal,
    fee_actual_detail: feeTotal !== null ? { fee_commission: feeTotal } : null,
    shipping_seller_actual: shipping,
    net_received: feeTotal !== null && shipping !== null ? round2(itemsTotal - feeTotal - shipping) : null,
    raw: { order: o, shipmentCosts: opts.shipmentCosts ?? null, shipmentStatus: opts.shipmentStatus ?? null },
  };
}
