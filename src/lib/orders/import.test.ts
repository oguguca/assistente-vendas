import { describe, expect, it } from "vitest";
import { autoMap, findHeaderRow, mapStatus, parseDate, rowsToOrders } from "./import";

describe("importação de relatórios", () => {
  it("Shopee: reconhece colunas, agrupa itens e não duplica taxas repetidas por linha", () => {
    const rows = [
      ["ID do pedido", "Status do pedido", "Data de criação do pedido", "Número de referência SKU", "Nome do Produto", "Quantidade", "Preço acordado", "Taxa de comissão", "Taxa de serviço", "Valor total liberado"],
      ["2612AB", "Concluído", "01/12/2026 10:15", "CART-A5-VL", "Cartela A5", "2", "29,90", "16,96", "0", "42,84"],
      ["2612AB", "Concluído", "01/12/2026 10:15", "KIT3-CART-A5-VL", "Kit 3", "1", "69,90", "16,96", "0", "42,84"],
      ["2612CD", "A enviar", "02/12/2026 08:00", "CART-A5-VL", "Cartela A5", "1", "29,90", "10,48", "", "19,42"],
    ];
    const header = findHeaderRow(rows);
    const map = autoMap(rows[header]);
    expect(map.external_id).toBe(0);
    expect(map.status).toBe(1);
    expect(map.sku).toBe(3);
    expect(map.fee_commission).toBe(7);
    const { orders, skipped } = rowsToOrders("shopee", rows, header, map);
    expect(skipped).toHaveLength(0);
    expect(orders).toHaveLength(2);
    const [a, b] = orders;
    expect(a.items).toHaveLength(2);
    expect(a.items_total).toBe(129.7);
    expect(a.fee_actual).toBe(16.96);
    expect(a.status).toBe("entregue");
    expect(a.order_date).toBe("2026-12-01T13:15:00.000Z");
    expect(b.status).toBe("a_produzir");
    expect(b.net_received).toBe(19.42);
  });

  it("Mercado Livre: cabeçalho abaixo de linhas de título e valores negativos", () => {
    const rows = [
      ["Vendas"],
      [],
      ["N.º de venda", "Data da venda", "Estado", "SKU", "Título do anúncio", "Unidades", "Preço unitário de venda do anúncio (BRL)", "Tarifa de venda e impostos (BRL)", "Tarifas de envio (BRL)", "Total (BRL)"],
      ["2000001", "1 de dezembro de 2026 14:05", "Entregue", "CART-A5-VL", "Cartela", 1, 34.9, -10.69, 0, 24.21],
    ];
    const header = findHeaderRow(rows);
    expect(header).toBe(2);
    const { orders } = rowsToOrders("mercadolivre", rows, header, autoMap(rows[header]));
    expect(orders[0].fee_actual).toBe(10.69);
    expect(orders[0].shipping_seller_actual).toBe(0);
    expect(orders[0].net_received).toBe(24.21);
    expect(orders[0].order_date).toBe("2026-12-01T17:05:00.000Z");
  });

  it("TikTok: nomes em inglês", () => {
    const rows = [
      ["Order ID", "Order Status", "Created Time", "Seller SKU", "Product Name", "Quantity", "SKU Subtotal After Discount", "Platform commission fee", "SFP service fee"],
      ["57700", "Delivered", "2026-12-01 09:00:00", "CART-A5-VL", "Cartela", "1", "30.00", "-3.00", "-1.80"],
    ];
    const { orders } = rowsToOrders("tiktok", rows, 0, autoMap(rows[0]));
    expect(orders[0].items[0].unit_price).toBe(30);
    expect(orders[0].fee_actual).toBe(4.8);
    expect(orders[0].fee_actual_detail).toEqual({ fee_commission: 3, fee_service: 1.8 });
  });

  it("status e datas", () => {
    expect(mapStatus("Cancelado")).toBe("cancelado");
    expect(mapStatus("A caminho")).toBe("enviado");
    expect(mapStatus("Awaiting shipment")).toBe("a_produzir");
    expect(parseDate("2026-12-01T10:00:00Z")).toBe("2026-12-01T10:00:00.000Z");
    expect(parseDate("bobagem")).toBeNull();
  });
});
