import { describe, expect, it } from "vitest";
import { quoteFromTable, segmentsFromTable, tierBoundaries } from "../fees/engine";
import { PROFILE, SHOPEE_V1, TIKTOK_V1 } from "../fees/fixtures";
import {
  baseCosts,
  ceilCents,
  evaluate,
  findPrice,
  roundDownToEnding,
  roundUpToEnding,
  solvePrice,
  tierWarnings,
  type BaseCosts,
  type PricingSettings,
} from "./engine";

const SETTINGS: PricingSettings = {
  tax_mode: "percent",
  tax_percent: 0,
  mei_monthly: 0,
  estimated_orders_month: 100,
  desired_margin_pct: 20,
  returns_reserve_pct: 0,
  safety_margin_pct: 0,
  price_ending: "90",
  low_margin_kit_pct: 15,
};

function base(production: number, packaging = 0, extra: Partial<BaseCosts> = {}): BaseCosts {
  return { ...baseCosts({ production, packaging }, SETTINGS, 0), ...extra };
}

const shopeeSegs = segmentsFromTable(SHOPEE_V1, PROFILE);
const shopeeQuote = (p: number) => quoteFromTable(SHOPEE_V1, p, PROFILE);
const r90 = (p: number) => roundUpToEnding(p, "90");

describe("arredondamento", () => {
  it("sobe para ,90 ou ,99", () => {
    expect(roundUpToEnding(25.83, "90")).toBe(25.9);
    expect(roundUpToEnding(25.95, "90")).toBe(26.9);
    expect(roundUpToEnding(25.9, "90")).toBe(25.9);
    expect(roundUpToEnding(25.95, "99")).toBe(25.99);
    expect(roundDownToEnding(79.99, "90")).toBe(79.9);
    expect(roundDownToEnding(79.99, "99")).toBe(79.99);
    expect(ceilCents(55.625)).toBe(55.63);
    expect(ceilCents(55.6)).toBe(55.6);
  });
});

describe("configurações viram custos por pedido", () => {
  it("rateio, reserva e MEI", () => {
    const b = baseCosts(
      { production: 10, packaging: 2 },
      { ...SETTINGS, tax_mode: "mei_fixed", mei_monthly: 80, returns_reserve_pct: 5, estimated_orders_month: 40 },
      200,
    );
    expect(b.fixedShare).toBe(5);
    expect(b.reserve).toBeCloseTo(0.6);
    expect(b.taxFixed).toBe(2);
    expect(b.taxPct).toBe(0);
  });
});

describe("solver por faixa", () => {
  it("Shopee faixa 1: (11 + 4,50) / (1 − 20% − 20%)", () => {
    const s = solvePrice(shopeeSegs, base(10, 1), 20);
    expect(s.price).toBeCloseTo(25.8333, 3);
  });

  it("escolhe a faixa válida quando a primeira não comporta", () => {
    // margem 30%: faixa 1 daria R$ 89 (fora), faixa 2 daria R$ 100 (fora), faixa 3 = 60/0,56
    const s = solvePrice(shopeeSegs, base(40), 30);
    expect(s.price).toBeCloseTo(107.142, 2);
  });

  it("denominador ≤ 0 = inviável", () => {
    const s = solvePrice(shopeeSegs, base(10, 0, { taxPct: 50 }), 40);
    expect(s.price).toBeNull();
    expect(s.infeasible).toBe(true);
  });

  it("TikTok com teto da taxa de envio", () => {
    const segs = segmentsFromTable(TIKTOK_V1, PROFILE);
    // custo alto: preço acima de R$ 833,33, onde os 6% viram R$ 50 fixos
    const s = solvePrice(segs, base(700), 0);
    // (700 + 6 + 50) / (1 − 6%) = 804,26 → abaixo de 833,33, então vale o trecho sem teto: 706/0,88 = 802,27
    expect(s.price).toBeCloseTo(802.27, 1);
    const s2 = solvePrice(segs, base(900), 0);
    expect(s2.price).toBeCloseTo(956 / 0.94, 1);
  });
});

describe("preço final verificado pelo motor de taxas", () => {
  it("preço sugerido atinge a margem no preço arredondado", () => {
    const b = base(10, 1);
    const r = findPrice(shopeeSegs, shopeeQuote, b, 20, r90);
    expect(r.evaluation?.price).toBe(25.9);
    expect(r.evaluation!.profit).toBeGreaterThanOrEqual(0.2 * 25.9);
  });

  it("se o arredondamento pula para faixa mais cara, refaz a conta", () => {
    // solução na faixa 1 = 79,95 → arredondado 80,90 cai na faixa 2 e não atinge a margem
    const b = base(43.47);
    const r = findPrice(shopeeSegs, shopeeQuote, b, 20, r90);
    expect(r.evaluation?.price).toBe(90.9);
    expect(r.evaluation!.marginPct).toBeGreaterThanOrEqual(20);
  });

  it("preço mínimo = lucro zero", () => {
    const b = base(10, 1);
    const r = findPrice(shopeeSegs, shopeeQuote, b, 0, ceilCents);
    expect(r.evaluation?.price).toBe(19.38); // 15,5 / 0,8 = 19,375
    expect(r.evaluation!.profit).toBeGreaterThanOrEqual(0);
    const below = evaluate(19.37, shopeeQuote(19.37), b);
    expect(below.profit).toBeLessThan(0.01);
  });

  it("inviável é informado", () => {
    const r = findPrice(shopeeSegs, shopeeQuote, base(10, 0, { taxPct: 50 }), 40, r90);
    expect(r.evaluation).toBeNull();
    expect(r.infeasible).toBe(true);
  });
});

describe("aviso de mudança de faixa", () => {
  it("R$ 80,00 na Shopee lucra menos que R$ 79,90", () => {
    const b = base(30);
    const at80 = evaluate(80.9, shopeeQuote(80.9), b);
    const w = tierWarnings(at80, tierBoundaries(SHOPEE_V1), shopeeQuote, b, "90");
    expect(w).toHaveLength(1);
    expect(w[0].below.price).toBe(79.9);
    expect(w[0].betterBelow).toBe(true);
  });

  it("sem aviso longe da faixa", () => {
    const b = base(30);
    const ev = evaluate(150, shopeeQuote(150), b);
    expect(tierWarnings(ev, tierBoundaries(SHOPEE_V1), shopeeQuote, b, "90")).toHaveLength(0);
  });
});
