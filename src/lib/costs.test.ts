import { describe, expect, it } from "vitest";
import { computeCost, type CostContext } from "./costs";
import { parseDecimal, formatBRL, round2 } from "./format";
import type { Product, Supply } from "./types";

function supply(id: string, unit_cost: number, kind: "producao" | "embalagem" = "producao"): Supply {
  return { id, name: id, kind, unit: "un", price_paid: unit_cost, qty_purchased: 1, unit_cost, stock: 0, min_stock: 0, is_example: false, notes: null, purchase_url: null, price_updated_at: "2026-12-01T00:00:00Z", photo_url: null };
}

function product(id: string, extra: Partial<Product> = {}): Product {
  return {
    id, name: id, sku: id, description: null, photo_url: null, is_kit: false, original_art: true,
    category_shopee: null, category_tiktok: null, ml_category_id: null,
    weight_g: 0, pkg_length_cm: 0, pkg_width_cm: 0, pkg_height_cm: 0, stock: 0, min_stock: 0,
    production_minutes: 0, loss_pct: 0, ml_listing_type: "gold_special", ml_logistic_type: "drop_off",
    ml_shipping_mode: "me2", ml_shipping_cost_manual: 0, active: true, is_example: false, marketplaces: ["shopee", "mercadolivre", "tiktok"], is_custom: false, cost_basis: "unidade", sheet_width_cm: 19, sheet_height_cm: 27, sheet_gap_mm: 3, setup_minutes: 0, ...extra,
  };
}

const ctx: CostContext = {
  settings: { hourly_rate: 30 },
  supplies: [supply("papel", 2.0), supply("lam", 1.0), supply("env", 0.5, "embalagem"), supply("caixa", 1.2, "embalagem")],
  products: [
    product("cartela", { production_minutes: 4, loss_pct: 10 }),
    product("kit3", { is_kit: true, production_minutes: 1 }),
  ],
  productSupplies: [
    { product_id: "cartela", supply_id: "papel", role: "producao", qty: 0.5 },
    { product_id: "cartela", supply_id: "lam", role: "producao", qty: 0.5 },
    { product_id: "cartela", supply_id: "env", role: "embalagem", qty: 1 },
    { product_id: "kit3", supply_id: "caixa", role: "embalagem", qty: 1 },
  ],
  kitItems: [{ kit_id: "kit3", product_id: "cartela", qty: 3 }],
};

describe("computeCost", () => {
  it("produto: insumos + mão de obra + perda", () => {
    const c = computeCost("cartela", ctx);
    // insumos 1,00 + 1,50 + 0,50 = ... papel 0,5×2 = 1,00; lam 0,5×1 = 0,50 → 1,50
    expect(c.supplies).toBe(1.5);
    expect(c.labor).toBe(2); // 4 min × 30/h
    expect(c.loss).toBe(0.35); // 10% de 3,50
    expect(c.production).toBe(3.85);
    expect(c.packaging).toBe(0.5);
    expect(c.total).toBe(4.35);
  });

  it("kit: soma dos itens + montagem e uma única embalagem", () => {
    const c = computeCost("kit3", ctx);
    expect(c.production).toBe(round2(3.85 * 3 + 0.5)); // + 1 min de montagem
    expect(c.packaging).toBe(1.2); // só a caixa do kit, sem os envelopes individuais
    expect(c.total).toBe(round2(3.85 * 3 + 0.5 + 1.2));
  });
});

describe("formato brasileiro", () => {
  it("interpreta números digitados", () => {
    expect(parseDecimal("1.234,56")).toBe(1234.56);
    expect(parseDecimal("12,5")).toBe(12.5);
    expect(parseDecimal("R$ 4,50")).toBe(4.5);
    expect(parseDecimal("1.234")).toBe(1234);
    expect(parseDecimal("12.5")).toBe(12.5);
    expect(parseDecimal("1,234.56")).toBe(1234.56);
    expect(parseDecimal("-4,50")).toBe(-4.5);
    expect(parseDecimal("1,2,3")).toBeNull();
    expect(parseDecimal("abc")).toBeNull();
    expect(parseDecimal("")).toBeNull();
  });

  it("formata em reais", () => {
    expect(formatBRL(1234.5)).toBe("R$ 1.234,50");
  });
});
