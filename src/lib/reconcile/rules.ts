import { round2 } from "../format";
import type { FeeTable, SellerProfile } from "../fees/types";
import { findTier } from "../fees/engine";

export interface DiffResult {
  diff: number;
  flagged: boolean;
}

/**
 * Taxa prevista × cobrada. Marca em vermelho quando a diferença passa de
 * R$ diff_alert_abs OU de diff_alert_pct % da taxa prevista.
 */
export function compareFees(expected: number, actual: number, limits: { abs: number; pct: number }): DiffResult {
  const diff = round2(actual - expected);
  const abs = Math.abs(diff);
  const pct = expected > 0 ? (abs / expected) * 100 : abs > 0 ? Infinity : 0;
  return { diff, flagged: abs > limits.abs + 1e-9 || pct > limits.pct + 1e-9 };
}

export interface FeePoint {
  price: number;
  fee: number;
  orderId: string;
}

export interface TierSuggestion {
  marketplace: FeeTable["marketplace"];
  variant: string;
  tableVersion: number;
  tierMin: number;
  tierLabel: string | null;
  current: { commission: number; fixed: number };
  suggested: { commission: number; fixed: number };
  points: number;
  method: "regressao" | "um_preco";
}

/**
 * Estima comissão (%) e taxa fixa (R$) de uma faixa a partir das taxas realmente
 * cobradas (pedidos de 1 unidade). Com 2+ preços diferentes usa regressão linear;
 * com um preço só, mantém a taxa fixa da tabela e recalcula a comissão.
 */
export function suggestForTier(table: FeeTable, tierMin: number, points: FeePoint[], profile: SellerProfile): TierSuggestion | null {
  const tier = table.tiers.find((t) => t.price_min === tierMin);
  if (!tier || points.length === 0) return null;
  const affiliate =
    table.marketplace === "shopee" ? profile.shopee_affiliate_pct : table.marketplace === "tiktok" ? profile.tiktok_affiliate_pct : 0;
  const cpf =
    table.marketplace === "shopee" && profile.shopee_seller_type === "cpf" && profile.shopee_cpf_high_volume
      ? (table.params.cpf_high_volume_fee ?? 0)
      : 0;
  const extraPct = tier.additional_pct + (affiliate || 0);

  const prices = new Set(points.map((p) => p.price));
  let pctTotal: number;
  let fixedTotal: number;
  let method: TierSuggestion["method"];
  if (prices.size >= 2) {
    const n = points.length;
    const mx = points.reduce((s, p) => s + p.price, 0) / n;
    const my = points.reduce((s, p) => s + p.fee, 0) / n;
    const sxy = points.reduce((s, p) => s + (p.price - mx) * (p.fee - my), 0);
    const sxx = points.reduce((s, p) => s + (p.price - mx) ** 2, 0);
    const slope = sxy / sxx;
    pctTotal = slope * 100;
    fixedTotal = my - slope * mx;
    method = "regressao";
  } else {
    const avgFee = points.reduce((s, p) => s + p.fee, 0) / points.length;
    const price = points[0].price;
    fixedTotal = tier.fixed_fee + cpf;
    pctTotal = ((avgFee - fixedTotal) / price) * 100;
    method = "um_preco";
  }
  return {
    marketplace: table.marketplace,
    variant: table.variant,
    tableVersion: table.version,
    tierMin,
    tierLabel: tier.label,
    current: { commission: tier.commission_pct, fixed: tier.fixed_fee },
    suggested: {
      commission: Math.max(0, Math.round((pctTotal - extraPct) * 100) / 100),
      fixed: Math.max(0, round2(fixedTotal - cpf)),
    },
    points: points.length,
    method,
  };
}

/** Faixa do preço na tabela (para agrupar os pedidos). */
export function tierMinFor(table: FeeTable, price: number): number | null {
  return findTier(table, price)?.price_min ?? null;
}
