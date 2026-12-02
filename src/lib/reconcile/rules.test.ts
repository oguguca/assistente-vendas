import { describe, expect, it } from "vitest";
import { PROFILE, SHOPEE_V1, TIKTOK_V1 } from "../fees/fixtures";
import { compareFees, suggestForTier } from "./rules";

describe("comparação de taxas", () => {
  const limits = { abs: 0.1, pct: 1 };
  it("dentro da tolerância", () => {
    expect(compareFees(10.48, 10.48, limits)).toEqual({ diff: 0, flagged: false });
    expect(compareFees(20, 20.1, limits).flagged).toBe(false); // R$ 0,10 e 0,5%
  });
  it("acima de R$ 0,10 ou 1%", () => {
    expect(compareFees(20, 20.11, limits).flagged).toBe(true);
    expect(compareFees(5, 5.06, limits).flagged).toBe(true); // 1,2%
    expect(compareFees(10.48, 11.98, limits).diff).toBe(1.5);
  });
});

describe("sugestão de nova taxa", () => {
  it("regressão com preços diferentes recupera comissão e taxa fixa", () => {
    // Shopee passou a cobrar 22% + R$ 5,00 na primeira faixa
    const points = [19.9, 29.9, 49.9].map((p, i) => ({ price: p, fee: Math.round((p * 0.22 + 5) * 100) / 100, orderId: String(i) }));
    const s = suggestForTier(SHOPEE_V1, 0, points, PROFILE)!;
    expect(s.method).toBe("regressao");
    expect(s.suggested.commission).toBeCloseTo(22, 1);
    expect(s.suggested.fixed).toBeCloseTo(5, 1);
  });

  it("um preço só: mantém a taxa fixa e desconta a taxa adicional do TikTok", () => {
    // 30,00 → 12% de comissão + 6% de envio + R$ 4 = 9,40
    const s = suggestForTier(TIKTOK_V1, 0, [{ price: 30, fee: 9.4, orderId: "a" }], PROFILE)!;
    expect(s.method).toBe("um_preco");
    expect(s.suggested.fixed).toBe(4);
    expect(s.suggested.commission).toBeCloseTo(12, 2);
  });
});
