import type { CostBreakdown } from "../costs";
import { round2 } from "../format";
import type { FeeQuote, FeeSegment } from "../fees/types";
import type { Settings } from "../types";

/**
 * Custos que não dependem do marketplace, por unidade vendida (um anúncio = um item).
 */
export interface BaseCosts {
  production: number;
  packaging: number;
  /** Custos fixos mensais ÷ pedidos estimados por mês. */
  fixedShare: number;
  /** % de reserva para devoluções sobre (produção + embalagem). */
  reserve: number;
  /** MEI: valor mensal ÷ pedidos estimados (R$ por pedido). */
  taxFixed: number;
  /** Imposto percentual sobre o preço. */
  taxPct: number;
}

export type PricingSettings = Pick<
  Settings,
  | "tax_mode"
  | "tax_percent"
  | "mei_monthly"
  | "estimated_orders_month"
  | "desired_margin_pct"
  | "returns_reserve_pct"
  | "safety_margin_pct"
  | "price_ending"
  | "low_margin_kit_pct"
>;

export function baseCosts(cost: Pick<CostBreakdown, "production" | "packaging">, settings: PricingSettings, fixedCostsMonthly: number): BaseCosts {
  const orders = Math.max(1, settings.estimated_orders_month);
  return {
    production: cost.production,
    packaging: cost.packaging,
    fixedShare: fixedCostsMonthly / orders,
    reserve: ((cost.production + cost.packaging) * settings.returns_reserve_pct) / 100,
    taxFixed: settings.tax_mode === "mei_fixed" ? settings.mei_monthly / orders : 0,
    taxPct: settings.tax_mode === "percent" ? settings.tax_percent : 0,
  };
}

export interface Evaluation {
  price: number;
  quote: FeeQuote;
  fees: number;
  shipping: number;
  tax: number;
  production: number;
  packaging: number;
  fixedShare: number;
  reserve: number;
  profit: number;
  /** Lucro ÷ preço, em %. */
  marginPct: number;
}

/** Lucro de uma venda a um preço, com as taxas já calculadas pelo motor. */
export function evaluate(price: number, quote: FeeQuote, base: BaseCosts): Evaluation {
  const tax = round2((price * base.taxPct) / 100 + base.taxFixed);
  const profit = round2(
    price - quote.total - quote.shipping - tax - base.production - base.packaging - base.fixedShare - base.reserve,
  );
  return {
    price,
    quote,
    fees: quote.total,
    shipping: quote.shipping,
    tax,
    production: base.production,
    packaging: base.packaging,
    fixedShare: round2(base.fixedShare),
    reserve: round2(base.reserve),
    profit,
    marginPct: price > 0 ? (profit / price) * 100 : 0,
  };
}

/** Arredonda PARA CIMA até o próximo preço terminado em ,90 ou ,99. */
export function roundUpToEnding(price: number, ending: "90" | "99"): number {
  const cents = Number(ending) / 100;
  let candidate = Math.floor(price) + cents;
  if (candidate + 1e-9 < price) candidate += 1;
  return round2(candidate);
}

/** Maior preço terminado em ,90/,99 que seja ≤ price. */
export function roundDownToEnding(price: number, ending: "90" | "99"): number {
  const cents = Number(ending) / 100;
  let candidate = Math.floor(price) + cents;
  if (candidate > price + 1e-9) candidate -= 1;
  return round2(candidate);
}

/** Arredonda para cima no centavo. */
export function ceilCents(price: number): number {
  return Math.ceil(round2(price * 100) - 1e-6) / 100;
}

export interface SolveResult {
  price: number | null;
  /** Todos os trechos tinham denominador ≤ 0. */
  infeasible: boolean;
}

/**
 * Preço = (custo + embalagem + rateio + reserva + imposto fixo + taxa fixa + frete)
 *         / (1 − comissão% − adicionais% − imposto% − margem% − segurança%)
 *
 * Testa cada trecho (faixa) da tabela, verifica se o preço cai dentro dele
 * e devolve o MENOR preço válido ≥ lowerBound.
 */
export function solvePrice(
  segments: FeeSegment[],
  base: BaseCosts,
  targetPct: number,
  opts: { lowerBound?: number; shippingAbove?: { threshold: number; cost: number } } = {},
): SolveResult {
  const lower = opts.lowerBound ?? 0;
  const parts = splitForShipping(segments, opts.shippingAbove);
  let best: number | null = null;
  let anyFeasible = false;

  for (const seg of parts) {
    if (seg.max !== null && seg.max < lower) continue;
    const den = 1 - (seg.pct + base.taxPct + targetPct) / 100;
    if (den <= 0) continue;
    anyFeasible = true;
    const num = base.production + base.packaging + base.fixedShare + base.reserve + base.taxFixed + seg.fixed + seg.shipping;
    const raw = num / den;
    // Dentro do trecho a margem cresce com o preço: se a solução fica abaixo
    // do início do trecho, o próprio início já atende.
    const candidate = Math.max(raw, seg.min, lower);
    if (seg.max !== null && candidate > seg.max + 1e-9) continue;
    if (best === null || candidate < best) best = candidate;
  }
  return { price: best, infeasible: !anyFeasible };
}

type ShippingSegment = FeeSegment & { shipping: number };

function splitForShipping(segments: FeeSegment[], ship?: { threshold: number; cost: number }): ShippingSegment[] {
  if (!ship || ship.cost <= 0) return segments.map((s) => ({ ...s, shipping: 0 }));
  const out: ShippingSegment[] = [];
  for (const s of segments) {
    const below = s.min < ship.threshold;
    const above = s.max === null || s.max >= ship.threshold;
    if (below) out.push({ ...s, max: s.max === null ? ship.threshold - 0.001 : Math.min(s.max, ship.threshold - 0.001), shipping: 0 });
    if (above) out.push({ ...s, min: Math.max(s.min, ship.threshold), shipping: ship.cost });
  }
  return out;
}

export type Quoter = (price: number) => FeeQuote;

/**
 * Acha o menor preço (arredondado) cujo lucro real — calculado pelo motor de taxas
 * no preço final — atinge a margem alvo. Se o arredondamento empurrar o preço
 * para uma faixa mais cara, refaz a conta a partir dessa faixa.
 */
export function findPrice(
  segments: FeeSegment[],
  quote: Quoter,
  base: BaseCosts,
  targetPct: number,
  round: (p: number) => number,
  opts: { shippingAbove?: { threshold: number; cost: number } } = {},
): { evaluation: Evaluation | null; infeasible: boolean } {
  let lower = 0;
  for (let i = 0; i < 200; i++) {
    const solved = solvePrice(segments, base, targetPct, { lowerBound: lower, shippingAbove: opts.shippingAbove });
    if (solved.price === null) return { evaluation: null, infeasible: true };
    const price = round(solved.price);
    // Verificação final no preço arredondado, com o motor de taxas.
    const ev = evaluate(price, quote(price), base);
    if (ev.profit + 0.005 >= (targetPct / 100) * price) return { evaluation: ev, infeasible: false };
    lower = price + 0.01;
  }
  return { evaluation: null, infeasible: true };
}

export interface TierWarning {
  boundary: number;
  below: Evaluation;
  current: Evaluation;
  /** Vender abaixo da faixa dá lucro igual ou maior. */
  betterBelow: boolean;
}

/**
 * Avisa quando o preço está logo acima de uma mudança de faixa
 * (ex.: R$ 80,00 na Shopee paga muito mais que R$ 79,90).
 */
export function tierWarnings(
  current: Evaluation,
  boundaries: number[],
  quote: Quoter,
  base: BaseCosts,
  ending: "90" | "99",
): TierWarning[] {
  const out: TierWarning[] = [];
  for (const b of boundaries) {
    if (current.price < b || current.price >= b * 1.2) continue;
    const belowPrice = roundDownToEnding(b - 0.01, ending);
    if (belowPrice <= 0) continue;
    const below = evaluate(belowPrice, quote(belowPrice), base);
    const feeJump = current.fees - below.fees > current.price - below.price;
    if (!feeJump && below.profit < current.profit) continue;
    out.push({ boundary: b, below, current, betterBelow: below.profit >= current.profit });
  }
  return out;
}

/** Peso dos custos "por pedido" (taxas fixas, embalagem, rateio, frete) no preço, em %. */
export function perOrderWeightPct(ev: Evaluation): number {
  const fixedFees = ev.quote.lines.filter((l) => l.pct === undefined).reduce((s, l) => s + l.amount, 0);
  return ev.price > 0 ? ((fixedFees + ev.packaging + ev.fixedShare + ev.shipping) / ev.price) * 100 : 0;
}
