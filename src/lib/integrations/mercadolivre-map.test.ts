import { describe, expect, it } from "vitest";
import { mlOrderToNormalized } from "./mercadolivre-map";

describe("pedido do Mercado Livre", () => {
  const order = {
    id: 2000009999,
    date_created: "2026-12-01T10:00:00.000-03:00",
    status: "paid",
    buyer: { nickname: "COMPRADOR1" },
    shipping: { id: 4455 },
    order_items: [
      { item: { id: "MLB123", title: "Cartela A5", seller_sku: "CART-A5-VL" }, quantity: 2, unit_price: 34.9, sale_fee: 10.69 },
    ],
  };

  it("tarifa por unidade × quantidade e frete do vendedor", () => {
    const n = mlOrderToNormalized(order, {
      sellerId: "77",
      shipmentCosts: { senders: [{ user_id: 77, cost: 12.35 }, { user_id: 1, cost: 5 }] },
      shipmentStatus: "shipped",
    });
    expect(n.fee_actual).toBe(21.38);
    expect(n.shipping_seller_actual).toBe(12.35);
    expect(n.items_total).toBe(69.8);
    expect(n.net_received).toBe(36.07);
    expect(n.status).toBe("enviado");
    expect(n.order_date).toBe("2026-12-01T13:00:00.000Z");
    expect(n.items[0].sku).toBe("CART-A5-VL");
  });

  it("cancelado e sem tarifa informada", () => {
    const n = mlOrderToNormalized({ ...order, status: "cancelled", order_items: [{ ...order.order_items[0], sale_fee: null }] });
    expect(n.status).toBe("cancelado");
    expect(n.fee_actual).toBeNull();
  });
});
