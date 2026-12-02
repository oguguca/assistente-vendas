import { describe, expect, it } from "vitest";
import type { CostContext } from "./costs";
import type { Product, Supply } from "./types";
import { parseQuantities, parseSizes, stickersPerSheet, variantCosts, type VariationValue } from "./variants";

describe("adesivos por folha", () => {
  it("folha útil 19x27 cm com 3 mm entre adesivos", () => {
    expect(stickersPerSheet(19, 27, 3, 3, 3)).toBe(40); // 5 × 8
    expect(stickersPerSheet(19, 27, 5, 5, 3)).toBe(15); // 3 × 5
    expect(stickersPerSheet(19, 27, 7, 7, 3)).toBe(6); // 2 × 3
    expect(stickersPerSheet(19, 27, 30, 30, 3)).toBe(0);
  });

  it("testa as duas orientações", () => {
    // 10x4: em pé cabem 1×6 = 6; deitado 4 × 2 = 8
    expect(stickersPerSheet(19, 27, 4, 10, 3)).toBe(8);
  });
});

describe("leitura das variações", () => {
  it("quantidades", () => {
    expect(parseQuantities("50, 100,150 200; 100")).toEqual([50, 100, 150, 200]);
    expect(() => parseQuantities("50, abc")).toThrow();
  });
  it("tamanhos", () => {
    expect(parseSizes("3x3, 4 x 4, 5X5cm, 3,5x5")).toEqual([
      { w: 3, h: 3 },
      { w: 4, h: 4 },
      { w: 5, h: 5 },
      { w: 3.5, h: 5 },
    ]);
    expect(parseSizes("3x3,4x4")).toEqual([{ w: 3, h: 3 }, { w: 4, h: 4 }]);
    expect(() => parseSizes("grande")).toThrow();
    expect(() => parseSizes("3x3, banana")).toThrow();
  });
});

describe("custo por variação", () => {
  const product = {
    id: "p", name: "Adesivo personalizado", sku: "P", description: null, photo_url: null, is_kit: false, original_art: true,
    category_shopee: null, category_tiktok: null, ml_category_id: null, weight_g: 0, pkg_length_cm: 0, pkg_width_cm: 0, pkg_height_cm: 0,
    stock: 0, min_stock: 0, production_minutes: 3, loss_pct: 0, ml_listing_type: "gold_special", ml_logistic_type: "drop_off",
    ml_shipping_mode: "me2", ml_shipping_cost_manual: 0, active: true, is_example: false, marketplaces: ["shopee"], is_custom: true,
    cost_basis: "folha", sheet_width_cm: 19, sheet_height_cm: 27, sheet_gap_mm: 3, setup_minutes: 10,
  } satisfies Product;
  const supply = (id: string, unit_cost: number, kind: "producao" | "embalagem"): Supply => ({
    id, name: id, kind, unit: "un", price_paid: unit_cost, qty_purchased: 1, unit_cost, stock: 0, min_stock: 0, is_example: false,
    notes: null, purchase_url: null, price_updated_at: "2026-12-01T00:00:00Z", photo_url: null,
  });
  const ctx: CostContext = {
    settings: { hourly_rate: 30 },
    supplies: [supply("folha-vinil", 2, "producao"), supply("envelope", 0.5, "embalagem")],
    products: [product],
    productSupplies: [
      { product_id: "p", supply_id: "folha-vinil", role: "producao", qty: 1 },
      { product_id: "p", supply_id: "envelope", role: "embalagem", qty: 1 },
    ],
    kitItems: [],
  };
  const v = (axis: "quantidade" | "tamanho", qty: number | null, w: number | null, position: number): VariationValue => ({
    product_id: "p", axis, qty, width_cm: w, height_cm: w, position,
  });

  it("folhas = quantidade ÷ adesivos por folha, arredondado para cima", () => {
    const res = variantCosts(product, ctx, [v("quantidade", 50, null, 0), v("quantidade", 100, null, 1), v("tamanho", null, 5, 0)]);
    // por folha: R$ 2 + 3 min × R$ 30/h = R$ 3,50; preparo: 10 min = R$ 5,00
    const [q50, q100] = res;
    expect(q50.perSheet).toBe(15);
    expect(q50.sheets).toBe(4);
    expect(q50.production).toBe(19); // 4 × 3,50 + 5
    expect(q50.total).toBe(19.5); // + envelope
    expect(q100.sheets).toBe(7);
    expect(q100.production).toBe(29.5);
  });

  it("gera todas as combinações", () => {
    const vals = [50, 100, 150].map((q, i) => v("quantidade", q, null, i)).concat([3, 4].map((s, i) => v("tamanho", null, s, i)));
    expect(variantCosts(product, ctx, vals)).toHaveLength(6);
  });
});
