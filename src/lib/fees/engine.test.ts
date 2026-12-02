import { describe, expect, it } from "vitest";
import { currentTables, findTier, pickTable, quoteFromTable, segmentsFromTable, staleTables } from "./engine";
import { ML_ESTIMATE, PROFILE, SHOPEE_V1, TIKTOK_V1 } from "./fixtures";

describe("Shopee", () => {
  it("até R$ 79,99: 20% + R$ 4,50", () => {
    const q = quoteFromTable(SHOPEE_V1, 29.9, PROFILE);
    expect(q.total).toBe(10.48); // 5,98 + 4,50
    expect(q.tierLabel).toBe("Até R$ 79,99");
  });

  it("R$ 80,00 muda de faixa: 14% + R$ 16,00", () => {
    expect(quoteFromTable(SHOPEE_V1, 79.99, PROFILE).total).toBe(20.5); // 16,00 + 4,50
    expect(quoteFromTable(SHOPEE_V1, 80, PROFILE).total).toBe(27.2); // 11,20 + 16,00
  });

  it("faixas de R$ 100 e R$ 200", () => {
    expect(quoteFromTable(SHOPEE_V1, 150, PROFILE).total).toBe(41); // 21 + 20
    expect(quoteFromTable(SHOPEE_V1, 250, PROFILE).total).toBe(61); // 35 + 26
  });

  it("vendedor CPF com mais de 450 pedidos em 90 dias paga + R$ 3,00 por item", () => {
    const cpf = { ...PROFILE, shopee_seller_type: "cpf" as const, shopee_cpf_high_volume: true };
    expect(quoteFromTable(SHOPEE_V1, 29.9, cpf).total).toBe(13.48);
    // CNPJ não paga mesmo marcado
    const cnpj = { ...PROFILE, shopee_cpf_high_volume: true };
    expect(quoteFromTable(SHOPEE_V1, 29.9, cnpj).total).toBe(10.48);
  });

  it("comissão de afiliado opcional", () => {
    const aff = { ...PROFILE, shopee_affiliate_pct: 10 };
    expect(quoteFromTable(SHOPEE_V1, 50, aff).total).toBe(19.5); // 10 + 4,5 + 5
    expect(quoteFromTable(SHOPEE_V1, 50, aff, { includeAffiliate: false }).total).toBe(14.5);
  });
});

describe("TikTok Shop", () => {
  it("abaixo de R$ 50: 10% + R$ 4,00 + 6% do programa de envio", () => {
    expect(quoteFromTable(TIKTOK_V1, 30, PROFILE).total).toBe(8.8); // 3 + 4 + 1,8
  });

  it("R$ 50 ou mais: 6% + R$ 6,00 + 6%", () => {
    expect(quoteFromTable(TIKTOK_V1, 50, PROFILE).total).toBe(12); // 3 + 6 + 3
  });

  it("programa de envio limitado a R$ 50,00 por item", () => {
    const q = quoteFromTable(TIKTOK_V1, 1000, PROFILE);
    expect(q.lines.find((l) => l.label === "Programa de Taxa de Envio")?.amount).toBe(50);
    expect(q.total).toBe(116); // 60 + 6 + 50
  });

  it("período de comissão zero zera só a comissão percentual", () => {
    const promo = { ...PROFILE, tiktok_zero_commission_start: "2026-11-01", tiktok_zero_commission_end: "2026-11-30" };
    expect(quoteFromTable(TIKTOK_V1, 30, promo, { saleDate: "2026-11-15" }).total).toBe(5.8);
    expect(quoteFromTable(TIKTOK_V1, 30, promo, { saleDate: "2026-12-01" }).total).toBe(8.8);
    // Sem data (precificação) a promoção não é considerada.
    expect(quoteFromTable(TIKTOK_V1, 30, promo).total).toBe(8.8);
  });

  it("trechos lineares respeitam o teto", () => {
    const segs = segmentsFromTable(TIKTOK_V1, PROFILE);
    const top = segs[segs.length - 1];
    expect(top.min).toBeCloseTo(833.33, 2);
    expect(top.pct).toBe(6);
    expect(top.fixed).toBe(56);
  });
});

describe("Mercado Livre (estimativa)", () => {
  it("marca como estimativa", () => {
    const q = quoteFromTable(ML_ESTIMATE, 30, PROFILE);
    expect(q.source).toBe("estimativa");
    expect(q.total).toBe(10.1); // 3,60 + 6,50
  });

  it("abaixo de R$ 12,50 o custo fixo é 50% do preço", () => {
    expect(quoteFromTable(ML_ESTIMATE, 10, PROFILE).total).toBe(6.2);
  });
});

describe("versões", () => {
  const v2 = { ...SHOPEE_V1, id: "shopee-2", version: 2, valid_from: "2027-01-01", last_checked_at: "2027-01-01" };
  const tables = [SHOPEE_V1, v2, TIKTOK_V1];

  it("usa a versão vigente na data", () => {
    expect(pickTable(tables, "shopee", "padrao", "2026-12-15")?.version).toBe(1);
    expect(pickTable(tables, "shopee", "padrao", "2027-01-01")?.version).toBe(2);
    expect(pickTable(tables, "shopee", "padrao", "2026-09-30")).toBeNull();
  });

  it("alerta quando a conferência passou de 30 dias", () => {
    const current = currentTables(tables, "2027-01-05");
    // Shopee v2 conferida há 4 dias; TikTok conferida há 34 dias.
    expect(staleTables(current, "2027-01-05", 30).map((s) => s.table.id)).toEqual(["tiktok-1"]);
    const stale = staleTables(currentTables(tables, "2026-12-31"), "2027-01-02", 30);
    expect(stale.map((s) => s.table.id).sort()).toEqual(["shopee-1", "tiktok-1"]);
  });

  it("faixa com limite máximo inclusivo", () => {
    expect(findTier(SHOPEE_V1, 99.99)?.price_min).toBe(80);
    expect(findTier(SHOPEE_V1, 100)?.price_min).toBe(100);
  });
});
