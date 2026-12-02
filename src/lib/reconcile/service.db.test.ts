// Teste de integração: usa o banco do DATABASE_URL, cria pedidos TESTE-CONC-* e apaga no fim.
import { afterAll, describe, expect, it } from "vitest";
import { pool, sql } from "@/lib/db";
import { upsertOrders } from "@/lib/orders/upsert";
import { feeSuggestions, reconcileOrders } from "@/lib/reconcile/service";

const ids: string[] = [];

describe.runIf(process.env.RUN_DB_TESTS === "1")("conciliação no banco (npm run test:db)", () => {
  afterAll(async () => {
    await sql("delete from orders where external_id like 'TESTE-CONC-%'");
    await pool().end();
  });

  it("marca só o pedido divergente e sugere nova taxa", async () => {
    const base = {
      marketplace: "shopee" as const,
      order_date: new Date().toISOString(),
      status: "entregue" as const,
      buyer_name: null,
      seller_discount: 0,
      fee_actual_detail: null,
      shipping_seller_actual: null,
      net_received: null,
      raw: null,
    };
    const item = (price: number) => [{ sku: "CART-A5-VL", external_item_id: null, title: "Cartela", qty: 1, unit_price: price }];
    const summary = await upsertOrders(
      [
        { ...base, external_id: "TESTE-CONC-1", items: item(29.9), items_total: 29.9, fee_actual: 10.48 },
        { ...base, external_id: "TESTE-CONC-2", items: item(29.9), items_total: 29.9, fee_actual: 11.98 },
      ],
      "import",
      "teste",
    );
    ids.push(...summary.orderIds);
    expect(summary.unmatchedSkus).toEqual([]);
    const flagged = await reconcileOrders(ids);
    expect(flagged).toBe(1);
    const rows = await sql<{ external_id: string; fee_expected: number; fee_diff: number; fee_flagged: boolean; profit_actual: number }>(
      "select external_id, fee_expected, fee_diff, fee_flagged, profit_actual from orders where id = any($1::uuid[]) order by external_id",
      [ids],
    );
    expect(rows[0].fee_expected).toBe(10.48);
    expect(rows[0].fee_flagged).toBe(false);
    expect(rows[1].fee_diff).toBe(1.5);
    expect(rows[1].fee_flagged).toBe(true);
    const sg = await feeSuggestions();
    expect(sg.some((s) => s.marketplace === "shopee" && s.tierMin === 0)).toBe(true);
  }, 60_000);
});
