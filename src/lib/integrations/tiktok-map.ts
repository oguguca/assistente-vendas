import { createHmac } from "node:crypto";
import { round2 } from "../format";
import type { NormalizedOrder, OrderStatus } from "../orders/types";

/**
 * Assinatura da TikTok Shop Open API (versões 202309+):
 * app_secret + path + (parâmetros ordenados, sem sign e access_token, como chave+valor) + corpo + app_secret,
 * HMAC-SHA256 com o app_secret, em hex.
 */
export function tiktokSign(appSecret: string, path: string, params: Record<string, string>, body = ""): string {
  const keys = Object.keys(params)
    .filter((k) => k !== "sign" && k !== "access_token")
    .sort();
  const base = `${appSecret}${path}${keys.map((k) => `${k}${params[k]}`).join("")}${body}${appSecret}`;
  return createHmac("sha256", appSecret).update(base).digest("hex");
}

export interface TiktokOrder {
  id: string;
  status: string;
  create_time: number;
  buyer_email?: string;
  line_items: {
    sku_id?: string;
    seller_sku?: string;
    product_id?: string;
    product_name?: string;
    sale_price?: string;
    original_price?: string;
    seller_discount?: string;
  }[];
}

/** Transações do extrato (GET /finance/202309/orders/{id}/statement_transactions). */
export interface TiktokStatement {
  statement_transactions?: {
    fee_tax_amount?: string;
    settlement_amount?: string;
    revenue_amount?: string;
    fee_tax_breakdown?: { fee?: Record<string, string> };
    shipping_cost_amount?: string;
  }[];
}

const STATUS: Record<string, OrderStatus> = {
  ON_HOLD: "a_produzir",
  AWAITING_SHIPMENT: "a_produzir",
  AWAITING_COLLECTION: "a_produzir",
  PARTIALLY_SHIPPING: "enviado",
  IN_TRANSIT: "enviado",
  DELIVERED: "entregue",
  COMPLETED: "entregue",
  CANCELLED: "cancelado",
};

const FEE_KEYS: Record<string, string> = {
  platform_commission_amount: "fee_commission",
  transaction_fee_amount: "fee_transaction",
  sfp_service_fee_amount: "fee_service",
  affiliate_commission_amount: "fee_affiliate",
  affiliate_partner_commission_amount: "fee_affiliate",
};

const n = (v: string | undefined) => (v === undefined || v === "" ? 0 : Number(v));

export function tiktokOrderToNormalized(o: TiktokOrder, statement: TiktokStatement | null): NormalizedOrder {
  // Cada line_item do TikTok é UMA unidade: agrupamos por SKU.
  const map = new Map<string, { sku: string | null; id: string | null; title: string | null; qty: number; total: number }>();
  for (const li of o.line_items) {
    const key = li.sku_id ?? li.seller_sku ?? li.product_name ?? "?";
    const cur = map.get(key) ?? { sku: li.seller_sku ?? null, id: li.product_id ?? null, title: li.product_name ?? null, qty: 0, total: 0 };
    cur.qty += 1;
    cur.total += n(li.sale_price);
    map.set(key, cur);
  }
  const items = [...map.values()].map((x) => ({
    sku: x.sku,
    external_item_id: x.id,
    title: x.title,
    qty: x.qty,
    unit_price: round2(x.total / x.qty),
  }));

  const txs = statement?.statement_transactions ?? [];
  const detail: Record<string, number> = {};
  let feeActual: number | null = null;
  let net: number | null = null;
  if (txs.length) {
    let total = 0;
    for (const t of txs) {
      const fees = t.fee_tax_breakdown?.fee;
      if (fees && Object.keys(fees).length) {
        for (const [k, v] of Object.entries(fees)) {
          const amount = Math.abs(n(v));
          if (!amount) continue;
          const key = FEE_KEYS[k] ?? "fee_other";
          detail[key] = round2((detail[key] ?? 0) + amount);
          total += amount;
        }
      } else {
        total += Math.abs(n(t.fee_tax_amount));
      }
    }
    feeActual = round2(total);
    net = round2(txs.reduce((s, t) => s + n(t.settlement_amount), 0));
  }

  return {
    marketplace: "tiktok",
    external_id: o.id,
    order_date: new Date(o.create_time * 1000).toISOString(),
    status: STATUS[o.status] ?? null,
    buyer_name: null,
    items,
    items_total: round2(items.reduce((s, it) => s + it.unit_price * it.qty, 0)),
    seller_discount: round2(o.line_items.reduce((s, li) => s + n(li.seller_discount), 0)),
    fee_actual: feeActual,
    fee_actual_detail: txs.length ? detail : null,
    shipping_seller_actual: null,
    net_received: net,
    raw: { order: o, statement },
  };
}
