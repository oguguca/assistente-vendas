import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { shopeeOrderToNormalized, shopeeSign } from "./shopee-map";
import { tiktokOrderToNormalized, tiktokSign } from "./tiktok-map";

describe("Shopee", () => {
  it("assina partner_id + path + timestamp + access_token + shop_id", () => {
    const s = shopeeSign("chave", { partnerId: "123", path: "/api/v2/order/get_order_list", timestamp: 1700000000, accessToken: "tok", shopId: "99" });
    expect(s).toBe(createHmac("sha256", "chave").update("123/api/v2/order/get_order_list1700000000tok99").digest("hex"));
  });

  it("pedido + detalhamento financeiro", () => {
    const n = shopeeOrderToNormalized(
      {
        order_sn: "2612ABC",
        order_status: "COMPLETED",
        create_time: 1764590400,
        item_list: [{ item_id: 1, item_sku: "CART-A5-VL", model_sku: "", model_quantity_purchased: 2, model_discounted_price: 29.9 }],
      },
      { order_income: { escrow_amount: 38.84, commission_fee: 11.96, service_fee: 0, seller_transaction_fee: 0, actual_shipping_fee: 0 } },
    );
    expect(n.items[0].sku).toBe("CART-A5-VL");
    expect(n.items_total).toBe(59.8);
    expect(n.fee_actual).toBe(11.96);
    expect(n.net_received).toBe(38.84);
    expect(n.status).toBe("entregue");
    expect(n.shipping_seller_actual).toBe(0);
  });

  it("sem extrato ainda: taxa real desconhecida", () => {
    const n = shopeeOrderToNormalized({ order_sn: "X", order_status: "READY_TO_SHIP", create_time: 1764590400, item_list: [] }, null);
    expect(n.fee_actual).toBeNull();
    expect(n.status).toBe("a_produzir");
  });
});

describe("TikTok Shop", () => {
  it("assinatura ordena parâmetros e ignora sign/access_token", () => {
    const s = tiktokSign("seg", "/order/202309/orders/search", { timestamp: "1", app_key: "k", access_token: "x" }, '{"a":1}');
    expect(s).toBe(createHmac("sha256", "seg").update('seg/order/202309/orders/searchapp_keyktimestamp1{"a":1}seg').digest("hex"));
  });

  it("agrupa line_items por SKU e lê taxas do extrato", () => {
    const n = tiktokOrderToNormalized(
      {
        id: "5770001",
        status: "DELIVERED",
        create_time: 1764590400,
        line_items: [
          { sku_id: "s1", seller_sku: "CART-A5-VL", product_name: "Cartela", sale_price: "30.00" },
          { sku_id: "s1", seller_sku: "CART-A5-VL", product_name: "Cartela", sale_price: "30.00" },
        ],
      },
      {
        statement_transactions: [
          {
            settlement_amount: "42.40",
            fee_tax_breakdown: { fee: { platform_commission_amount: "-6.00", sfp_service_fee_amount: "-3.60", transaction_fee_amount: "0", other_fee: "-8.00" } },
          },
        ],
      },
    );
    expect(n.items).toHaveLength(1);
    expect(n.items[0].qty).toBe(2);
    expect(n.items[0].unit_price).toBe(30);
    expect(n.fee_actual).toBe(17.6);
    expect(n.fee_actual_detail).toEqual({ fee_commission: 6, fee_service: 3.6, fee_other: 8 });
    expect(n.net_received).toBe(42.4);
    expect(n.status).toBe("entregue");
  });
});
