import { createHmac } from "node:crypto";
import { round2 } from "../format";
import type { NormalizedOrder, OrderStatus } from "../orders/types";

/**
 * Assinatura da Shopee Open Platform v2:
 * HMAC-SHA256(partner_key, partner_id + path + timestamp [+ access_token + shop_id]) em hex.
 */
export function shopeeSign(partnerKey: string, base: { partnerId: string; path: string; timestamp: number; accessToken?: string; shopId?: string }): string {
  const s = `${base.partnerId}${base.path}${base.timestamp}${base.accessToken ?? ""}${base.shopId ?? ""}`;
  return createHmac("sha256", partnerKey).update(s).digest("hex");
}

export interface ShopeeOrderDetail {
  order_sn: string;
  order_status: string;
  create_time: number;
  buyer_username?: string;
  item_list?: {
    item_id: number;
    item_name?: string;
    item_sku?: string;
    model_sku?: string;
    model_quantity_purchased: number;
    model_discounted_price: number;
    model_original_price?: number;
  }[];
}

export interface ShopeeEscrow {
  order_income?: {
    escrow_amount?: number;
    commission_fee?: number;
    service_fee?: number;
    seller_transaction_fee?: number;
    order_ams_commission_fee?: number;
    seller_discount?: number;
    actual_shipping_fee?: number;
    shopee_shipping_rebate?: number;
    buyer_paid_shipping_fee?: number;
  };
}

const STATUS: Record<string, OrderStatus> = {
  READY_TO_SHIP: "a_produzir",
  PROCESSED: "a_produzir",
  SHIPPED: "enviado",
  TO_CONFIRM_RECEIVE: "enviado",
  COMPLETED: "entregue",
  IN_CANCEL: "cancelado",
  CANCELLED: "cancelado",
  TO_RETURN: "devolvido",
};

export function shopeeOrderToNormalized(o: ShopeeOrderDetail, escrow: ShopeeEscrow | null): NormalizedOrder {
  const items = (o.item_list ?? []).map((it) => ({
    sku: it.model_sku || it.item_sku || null,
    external_item_id: String(it.item_id),
    title: it.item_name ?? null,
    qty: it.model_quantity_purchased,
    unit_price: round2(it.model_discounted_price),
  }));
  const inc = escrow?.order_income;
  const detail: Record<string, number> = {};
  if (inc) {
    if (inc.commission_fee) detail.fee_commission = round2(Math.abs(inc.commission_fee));
    if (inc.service_fee) detail.fee_service = round2(Math.abs(inc.service_fee));
    if (inc.seller_transaction_fee) detail.fee_transaction = round2(Math.abs(inc.seller_transaction_fee));
    if (inc.order_ams_commission_fee) detail.fee_affiliate = round2(Math.abs(inc.order_ams_commission_fee));
  }
  const feeActual = inc ? round2(Object.values(detail).reduce((s, v) => s + v, 0)) : null;
  // Frete pago pelo vendedor = frete real − subsídio da Shopee − frete pago pelo comprador (quando positivo).
  let shipping: number | null = null;
  if (inc && typeof inc.actual_shipping_fee === "number") {
    shipping = round2(Math.max(0, inc.actual_shipping_fee - (inc.shopee_shipping_rebate ?? 0) - (inc.buyer_paid_shipping_fee ?? 0)));
  }

  return {
    marketplace: "shopee",
    external_id: o.order_sn,
    order_date: new Date(o.create_time * 1000).toISOString(),
    status: STATUS[o.order_status] ?? null,
    buyer_name: o.buyer_username ?? null,
    items,
    items_total: round2(items.reduce((s, it) => s + it.unit_price * it.qty, 0)),
    seller_discount: round2(Math.abs(inc?.seller_discount ?? 0)),
    fee_actual: feeActual,
    fee_actual_detail: inc ? detail : null,
    shipping_seller_actual: shipping,
    net_received: inc?.escrow_amount ?? null,
    raw: { order: o, escrow },
  };
}
