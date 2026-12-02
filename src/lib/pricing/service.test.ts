import { afterEach, describe, expect, it, vi } from "vitest";
import { ML_ESTIMATE, PROFILE, SHOPEE_V1, TIKTOK_V1 } from "../fees/fixtures";
import type { Product, Settings, Supply } from "../types";
import { priceProduct, simulate, type PricingContext } from "./service";

const settings: Settings = {
  id: 1,
  ...PROFILE,
  tax_mode: "percent",
  tax_percent: 6,
  mei_monthly: 0,
  estimated_orders_month: 100,
  desired_margin_pct: 20,
  hourly_rate: 20,
  returns_reserve_pct: 3,
  safety_margin_pct: 2,
  price_ending: "90",
  low_margin_kit_pct: 15,
  diff_alert_abs: 0.1,
  diff_alert_pct: 1,
  fee_check_max_days: 30,
};

const supply = (id: string, unit_cost: number, kind: "producao" | "embalagem"): Supply => ({
  id, name: id, kind, unit: "un", price_paid: unit_cost, qty_purchased: 1, unit_cost, stock: 0, min_stock: 0, is_example: true, notes: null, purchase_url: null, price_updated_at: "2026-12-01T00:00:00Z", photo_url: null,
});

const product = (id: string, extra: Partial<Product> = {}): Product => ({
  id, name: id, sku: id, description: null, photo_url: null, is_kit: false, original_art: true,
  category_shopee: null, category_tiktok: null, ml_category_id: null, weight_g: 40,
  pkg_length_cm: 25, pkg_width_cm: 19, pkg_height_cm: 1, stock: 0, min_stock: 0,
  production_minutes: 5, loss_pct: 8, ml_listing_type: "gold_special", ml_logistic_type: "drop_off",
  ml_shipping_mode: "me2", ml_shipping_cost_manual: 0, active: true, is_example: true, marketplaces: ["shopee", "mercadolivre", "tiktok"], is_custom: false, cost_basis: "unidade", sheet_width_cm: 19, sheet_height_cm: 27, sheet_gap_mm: 3, setup_minutes: 0, ...extra,
});

function ctx(): PricingContext {
  const cartela = product("cartela");
  const kit = product("kit3", { is_kit: true, production_minutes: 1, loss_pct: 0 });
  return {
    catalog: {
      settings,
      fixedCosts: [{ id: "f", name: "x", monthly_amount: 90, is_example: true }],
      supplies: [supply("papel", 3, "producao"), supply("env", 0.35, "embalagem"), supply("papelao", 0.25, "embalagem")],
      products: [cartela, kit],
      productSupplies: [
        { product_id: "cartela", supply_id: "papel", role: "producao", qty: 0.5 },
        { product_id: "cartela", supply_id: "env", role: "embalagem", qty: 1 },
        { product_id: "cartela", supply_id: "papelao", role: "embalagem", qty: 1 },
        { product_id: "kit3", supply_id: "env", role: "embalagem", qty: 1 },
        { product_id: "kit3", supply_id: "papelao", role: "embalagem", qty: 1 },
      ],
      kitItems: [{ kit_id: "kit3", product_id: "cartela", qty: 3 }],
    },
    feeTables: [SHOPEE_V1, TIKTOK_V1, ML_ESTIMATE],
    listings: [{ product_id: "cartela", marketplace: "shopee", listed_price: 9.9, external_item_id: null, external_sku: null }],
    today: "2026-12-02",
    fixedCostsMonthly: 90,
    ml: { db: null as never, token: null, sellerId: null, estimateTable: null, profile: settings },
  };
}

describe("priceProduct", () => {
  it("calcula preço sugerido e mínimo nos 3 marketplaces", async () => {
    const pc = ctx();
    const res = await priceProduct(pc, pc.catalog.products[0]);
    expect(res.map((r) => r.marketplace)).toEqual(["shopee", "mercadolivre", "tiktok"]);
    for (const r of res) {
      expect(r.infeasible).toBeNull();
      expect(r.suggested).not.toBeNull();
      expect(r.minimum!.price).toBeLessThan(r.suggested!.price);
      expect(r.minimum!.profit).toBeGreaterThanOrEqual(0);
      expect(r.suggested!.marginPct).toBeGreaterThanOrEqual(22 - 0.01);
      expect(String(r.suggested!.price.toFixed(2)).endsWith(".90")).toBe(true);
    }
    const ml = res.find((r) => r.marketplace === "mercadolivre")!;
    expect(ml.source).toBe("estimativa");
    expect(ml.notes.join(" ")).toContain("categoria do Mercado Livre");
  });

  it("preço anunciado baixo gera alerta de prejuízo e sugestão de kit", async () => {
    const pc = ctx();
    const shopee = (await priceProduct(pc, pc.catalog.products[0]))[0];
    expect(shopee.listed!.profit).toBeLessThan(0);
    expect(shopee.warnings.some((w) => w.severe && w.text.includes("PREJUÍZO"))).toBe(true);
    expect(shopee.kitHint).toContain("Kit com 3");
  });

  it("kit usa uma única embalagem", async () => {
    const pc = ctx();
    const [single] = await priceProduct(pc, pc.catalog.products[0]);
    const [kit] = await priceProduct(pc, pc.catalog.products[1]);
    expect(kit.suggested!.packaging).toBe(single.suggested!.packaging);
    expect(kit.suggested!.price / 3).toBeLessThan(single.suggested!.price);
  });

  it("simulador mostra lucro em cada marketplace", async () => {
    const pc = ctx();
    const sim = await simulate(pc, pc.catalog.products[0], 29.9);
    expect(sim).toHaveLength(3);
    const shopee = sim[0].evaluation!;
    expect(shopee.fees).toBe(10.48);
  });
});

/** Banco falso: nenhuma resposta em cache e inserts aceitos. */
function fakeDb() {
  return { query: async () => ({ rows: [] }) } as never;
}

describe("Mercado Livre pela API oficial", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("usa listing_prices no preço final e inclui o frete pago pelo vendedor", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      calls.push(url);
      const u = new URL(url);
      if (u.pathname.endsWith("/listing_prices")) {
        const price = Number(u.searchParams.get("price"));
        expect(u.searchParams.get("logistic_type")).toBe("drop_off");
        expect(u.searchParams.get("shipping_mode")).toBe("me2");
        const fixed = price < 79 ? 6.5 : 0;
        const pctFee = Math.round(price * 13) / 100;
        return new Response(JSON.stringify({
          listing_type_id: "gold_special",
          sale_fee_amount: Math.round((pctFee + fixed) * 100) / 100,
          sale_fee_details: { percentage_fee: 13, fixed_fee: fixed },
        }));
      }
      return new Response(JSON.stringify({ coverage: { all_country: { list_cost: 21.45 } } }));
    });

    const pc = ctx();
    pc.ml = { ...pc.ml, db: fakeDb(), token: "tok", sellerId: "123" };
    const p = { ...pc.catalog.products[0], ml_category_id: "MLB1234" };
    const ml = (await priceProduct(pc, p)).find((r) => r.marketplace === "mercadolivre")!;
    expect(ml.source).toBe("api");
    expect(ml.suggested!.marginPct).toBeGreaterThanOrEqual(22 - 0.01);
    expect(ml.suggested!.quote.lines[0].pct).toBe(13);
    expect(calls.some((c) => c.includes("listing_prices"))).toBe(true);

    // Produto caro: acima de R$ 79 entra o frete pago pelo vendedor.
    pc.catalog.supplies[0] = { ...pc.catalog.supplies[0], unit_cost: 90 };
    const ml2 = (await priceProduct(pc, p)).find((r) => r.marketplace === "mercadolivre")!;
    expect(ml2.suggested!.price).toBeGreaterThan(79);
    expect(ml2.suggested!.shipping).toBe(21.45);
    expect(ml2.suggested!.marginPct).toBeGreaterThanOrEqual(22 - 0.01);
  });

  it("API fora do ar: cai para a estimativa marcada", async () => {
    vi.stubGlobal("fetch", async () => new Response("erro", { status: 500 }));
    const pc = ctx();
    pc.ml = { ...pc.ml, db: fakeDb(), token: "tok", sellerId: "123" };
    const p = { ...pc.catalog.products[0], ml_category_id: "MLB1234" };
    const ml = (await priceProduct(pc, p)).find((r) => r.marketplace === "mercadolivre")!;
    expect(ml.source).toBe("estimativa");
    expect(ml.suggested).not.toBeNull();
    expect(ml.notes.join(" ")).toContain("indisponível");
  });
});
