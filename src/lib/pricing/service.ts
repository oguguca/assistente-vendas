import "server-only";
import { computeCost, type CostBreakdown, type CostContext } from "../costs";
import { loadCatalog, loadFeeTables } from "../data";
import { pool, sql } from "../db";
import { pickTable, quoteFromTable, segmentsFromTable, tierBoundaries, variantFor } from "../fees/engine";
import { quoteMercadoLivre, type MlContext } from "../fees/mercadolivre";
import type { FeeQuote, FeeSegment, FeeTable, FeeTableRef, SellerProfile } from "../fees/types";
import { formatBRL, round2, todayISO } from "../format";
import { getMlAuth } from "../integrations/ml-auth";
import type { VariantCost } from "../variants";
import { MARKETPLACE_LABEL, MARKETPLACES, type FixedCost, type Marketplace, type Product, type Settings } from "../types";
import {
  baseCosts,
  ceilCents,
  evaluate,
  findPrice,
  perOrderWeightPct,
  roundDownToEnding,
  roundUpToEnding,
  solvePrice,
  tierWarnings,
  type BaseCosts,
  type Evaluation,
} from "./engine";

export interface Listing {
  product_id: string;
  marketplace: Marketplace;
  listed_price: number | null;
  external_item_id: string | null;
  external_sku: string | null;
}

export interface PricingContext {
  catalog: CostContext & { fixedCosts: FixedCost[]; settings: Settings };
  feeTables: FeeTable[];
  listings: Listing[];
  today: string;
  fixedCostsMonthly: number;
  ml: MlContext;
}

export interface MarketplacePricing {
  marketplace: Marketplace;
  label: string;
  infeasible: string | null;
  minimum: Evaluation | null;
  suggested: Evaluation | null;
  listed: Evaluation | null;
  table: FeeTableRef | null;
  source: FeeQuote["source"] | null;
  fetchedAt?: string;
  warnings: { text: string; severe: boolean }[];
  kitHint: string | null;
  notes: string[];
}

export async function loadPricingContext(): Promise<PricingContext> {
  const [catalog, feeTables, listings, auth] = await Promise.all([
    loadCatalog(),
    loadFeeTables(),
    sql<Listing & Record<string, unknown>>("select product_id, marketplace, listed_price, external_item_id, external_sku from product_listings"),
    getMlAuth().catch(() => null),
  ]);
  const today = todayISO();
  return {
    catalog,
    feeTables,
    listings,
    today,
    fixedCostsMonthly: catalog.fixedCosts.reduce((s, c) => s + Number(c.monthly_amount), 0),
    ml: {
      db: pool(),
      token: auth?.token ?? null,
      sellerId: auth?.sellerId ?? null,
      estimateTable: null,
      profile: catalog.settings,
    },
  };
}

function profileOf(s: Settings): SellerProfile {
  return s;
}

function targetPct(s: Settings) {
  return s.desired_margin_pct + s.safety_margin_pct;
}

/** Um "precificador" por marketplace: síncrono (tabela) ou assíncrono (API do ML). */
interface MarketPricer {
  table: FeeTable | null;
  quote: (price: number) => Promise<FeeQuote>;
  /** Trechos e frete para o solver; para a API do ML são derivados da estimativa. */
  segments: FeeSegment[];
  shippingAbove?: { threshold: number; cost: number };
  usesApi: boolean;
}

function pricerFor(pc: PricingContext, marketplace: Marketplace, product: Product): MarketPricer | null {
  const variant = variantFor(marketplace, product.ml_listing_type);
  const table = pickTable(pc.feeTables, marketplace, variant, pc.today);
  const profile = profileOf(pc.catalog.settings);

  if (marketplace === "mercadolivre") {
    const ml: MlContext = { ...pc.ml, estimateTable: table };
    const threshold = table?.params.free_shipping_min_price ?? 79;
    return {
      table,
      quote: (price) => quoteMercadoLivre(ml, product, price),
      segments: table ? segmentsFromTable(table, profile) : [],
      shippingAbove: { threshold, cost: product.ml_shipping_cost_manual },
      usesApi: Boolean(product.ml_category_id),
    };
  }
  if (!table) return null;
  return {
    table,
    quote: async (price) => quoteFromTable(table, price, profile),
    segments: segmentsFromTable(table, profile),
    usesApi: false,
  };
}

/** Lineariza uma cotação (taxa = P × pct + fixo) para refinar o preço com a API. */
function linearize(q: FeeQuote): FeeSegment {
  const pct = q.lines.reduce((s, l) => s + (l.pct ?? 0), 0);
  const pctAmount = q.lines.filter((l) => l.pct !== undefined).reduce((s, l) => s + l.amount, 0);
  return { min: 0, max: null, pct, fixed: Math.max(0, q.total - pctAmount), tierLabel: q.tierLabel };
}

/**
 * Preço com cotação assíncrona (API do ML): parte da solução da estimativa e
 * refina consultando a API no preço candidato até estabilizar.
 */
async function findPriceAsync(
  pricer: MarketPricer,
  base: BaseCosts,
  target: number,
  round: (p: number) => number,
): Promise<{ evaluation: Evaluation | null; infeasible: boolean }> {
  const seed = solvePrice(pricer.segments, base, target, { shippingAbove: pricer.shippingAbove });
  if (seed.price === null && pricer.segments.length > 0 && seed.infeasible) return { evaluation: null, infeasible: true };
  let price = round(seed.price ?? base.production * 2 + 10);
  const tried = new Set<number>();
  let bestOk: Evaluation | null = null;
  let last: Evaluation | null = null;

  for (let i = 0; i < 8 && !tried.has(price); i++) {
    tried.add(price);
    const q = await pricer.quote(price);
    const ev = evaluate(price, q, base);
    last = ev;
    // API indisponível: devolve a estimativa e quem chamou recalcula pela tabela.
    if (q.source !== "api") return { evaluation: ev, infeasible: false };
    const ok = ev.profit + 0.005 >= (target / 100) * price;
    if (ok && (!bestOk || price < bestOk.price)) bestOk = ev;

    // Resolve de novo com a comissão/custo fixo que a API devolveu neste preço.
    const solved = solvePrice([linearize(q)], base, target, {
      shippingAbove: q.shipping > 0 ? { threshold: 0, cost: q.shipping } : undefined,
    });
    if (solved.price === null) break;
    const next = round(solved.price);
    if (ok && next >= price) break; // estável: este é o menor preço neste trecho
    // Sem margem: sobe. Com margem e solução menor: testa o preço menor (outra faixa).
    price = ok ? next : Math.max(next, round(price + 0.01));
  }

  if (bestOk) return { evaluation: bestOk, infeasible: false };
  return { evaluation: null, infeasible: last === null || last.profit < 0 };
}

/** Marketplaces onde o produto é vendido (todos, se não marcado). */
export function marketsOf(product: Pick<Product, "marketplaces">): Marketplace[] {
  const set = product.marketplaces?.length ? product.marketplaces : MARKETPLACES;
  return MARKETPLACES.filter((m) => set.includes(m));
}

function syncQuoter(pc: PricingContext, marketplace: Marketplace, product: Product, table: FeeTable) {
  const profile = profileOf(pc.catalog.settings);
  const threshold = table.params.free_shipping_min_price ?? 79;
  return (price: number): FeeQuote => {
    const q = quoteFromTable(table, price, profile);
    if (marketplace === "mercadolivre" && price >= threshold && product.ml_shipping_cost_manual > 0) {
      return { ...q, shipping: round2(product.ml_shipping_cost_manual), notes: [...q.notes, "Frete pago pelo vendedor ESTIMADO (valor manual do produto)."] };
    }
    return q;
  };
}

export function productCost(pc: PricingContext, productId: string): CostBreakdown {
  return computeCost(productId, pc.catalog);
}

/** Precificação completa de um produto/kit em todos os marketplaces. */
export async function priceProduct(pc: PricingContext, product: Product): Promise<MarketplacePricing[]> {
  const settings = pc.catalog.settings;
  const cost = productCost(pc, product.id);
  const base = baseCosts(cost, settings, pc.fixedCostsMonthly);
  const ending = settings.price_ending;
  const roundSuggested = (p: number) => roundUpToEnding(p, ending);

  return Promise.all(
    marketsOf(product).map(async (marketplace): Promise<MarketplacePricing> => {
      const label = MARKETPLACE_LABEL[marketplace];
      const pricer = pricerFor(pc, marketplace, product);
      const empty: MarketplacePricing = {
        marketplace,
        label,
        infeasible: null,
        minimum: null,
        suggested: null,
        listed: null,
        table: null,
        source: null,
        warnings: [],
        kitHint: null,
        notes: [],
      };
      if (!pricer) return { ...empty, infeasible: "Nenhuma tabela de taxas vigente para este marketplace." };

      let minimum: Evaluation | null;
      let suggested: Evaluation | null;
      let infeasible = false;
      let quoteFn: (p: number) => Promise<FeeQuote> = pricer.quote;
      const extraNotes: string[] = [];

      if (pricer.usesApi) {
        const m = await findPriceAsync(pricer, base, 0, ceilCents);
        const s = await findPriceAsync(pricer, base, targetPct(settings), roundSuggested);
        minimum = m.evaluation;
        suggested = s.evaluation;
        infeasible = m.infeasible || s.infeasible;
        // Se a API falhou, a cotação veio como estimativa: recalcula pela tabela para escolher a faixa certa.
        if (suggested && suggested.quote.source !== "api" && pricer.table) {
          extraNotes.push(...suggested.quote.notes.filter((n) => n.includes("API")));
          const q = syncQuoter(pc, marketplace, product, pricer.table);
          minimum = findPrice(pricer.segments, q, base, 0, ceilCents, { shippingAbove: pricer.shippingAbove }).evaluation;
          suggested = findPrice(pricer.segments, q, base, targetPct(settings), roundSuggested, { shippingAbove: pricer.shippingAbove }).evaluation;
          quoteFn = async (p) => q(p);
        }
      } else {
        const q = syncQuoter(pc, marketplace, product, pricer.table!);
        quoteFn = async (p) => q(p);
        const m = findPrice(pricer.segments, q, base, 0, ceilCents, { shippingAbove: pricer.shippingAbove });
        const s = findPrice(pricer.segments, q, base, targetPct(settings), roundSuggested, { shippingAbove: pricer.shippingAbove });
        minimum = m.evaluation;
        suggested = s.evaluation;
        infeasible = m.infeasible || s.infeasible;
      }

      const listing = pc.listings.find((l) => l.product_id === product.id && l.marketplace === marketplace);
      const listed = listing?.listed_price ? evaluate(Number(listing.listed_price), await quoteFn(Number(listing.listed_price)), base) : null;

      const result: MarketplacePricing = {
        ...empty,
        minimum,
        suggested,
        listed,
        table: suggested?.quote.table ?? (pricer.table ? { id: pricer.table.id, version: pricer.table.version, variant: pricer.table.variant, valid_from: pricer.table.valid_from, last_checked_at: pricer.table.last_checked_at, is_estimate: pricer.table.is_estimate, source_urls: pricer.table.source_urls } : null),
        source: suggested?.quote.source ?? null,
        fetchedAt: suggested?.quote.fetchedAt,
        notes: [
          ...new Set([
            ...(marketplace === "mercadolivre" && !product.ml_category_id
              ? ["Cadastre a categoria do Mercado Livre (ex.: MLB1234) no produto para usar a API oficial de custos."]
              : []),
            ...extraNotes,
            ...(suggested?.quote.notes ?? []),
            ...cost.warnings,
          ]),
        ],
      };

      if (infeasible && !suggested) {
        result.infeasible =
          "Inviável neste marketplace: comissão + taxas + imposto + margem + margem de segurança chegam a 100% do preço ou mais, ou nenhuma faixa comporta o custo.";
        return result;
      }

      // Avisos de mudança de faixa
      if (suggested && pricer.table) {
        const boundaries = tierBoundaries(pricer.table);
        const nearby = boundaries.filter((b) => suggested!.price >= b && suggested!.price < b * 1.2);
        if (nearby.length > 0) {
          const below = new Map<number, FeeQuote>();
          for (const b of nearby) {
            const p = roundDownToEnding(b - 0.01, ending);
            if (p > 0) below.set(p, await quoteFn(p));
          }
          const q = (p: number) => below.get(round2(p)) ?? suggested!.quote;
          for (const w of tierWarnings(suggested, nearby, q, base, ending)) {
            result.warnings.push({
              severe: w.betterBelow,
              text: `${formatBRL(w.current.price)} está logo acima da mudança de faixa em ${formatBRL(w.boundary)}. A ${formatBRL(
                w.below.price,
              )} a taxa seria ${formatBRL(w.below.fees + w.below.shipping)} (contra ${formatBRL(
                w.current.fees + w.current.shipping,
              )}) e o lucro ${formatBRL(w.below.profit)} (contra ${formatBRL(w.current.profit)}).${
                w.betterBelow ? " Vender abaixo da faixa dá lucro igual ou maior." : ""
              }`,
            });
          }
        }
      }

      if (listed && listed.profit < 0) {
        result.warnings.push({ severe: true, text: `O preço anunciado (${formatBRL(listed.price)}) dá PREJUÍZO de ${formatBRL(-listed.profit)} por venda.` });
      } else if (listed && listed.marginPct < settings.desired_margin_pct) {
        result.warnings.push({
          severe: false,
          text: `O preço anunciado (${formatBRL(listed.price)}) tem margem de ${listed.marginPct.toFixed(1).replace(".", ",")}%, abaixo da desejada.`,
        });
      }

      // Sugestão de kit quando os custos por pedido pesam muito ou a margem está baixa
      if (!product.is_kit && suggested) {
        const weight = perOrderWeightPct(suggested);
        const lowListed = listed !== null && listed.marginPct < settings.low_margin_kit_pct;
        if (weight > settings.low_margin_kit_pct || lowListed) {
          result.kitHint = kitHint(pc, marketplace, product, cost, weight, suggested);
        }
      }
      return result;
    }),
  );
}

function kitHint(
  pc: PricingContext,
  marketplace: Marketplace,
  product: Product,
  cost: CostBreakdown,
  weightPct: number,
  single: Evaluation,
): string {
  const settings = pc.catalog.settings;
  const table = pickTable(pc.feeTables, marketplace, variantFor(marketplace, product.ml_listing_type), pc.today);
  const parts = [
    `Taxas fixas, embalagem e rateio pesam ${weightPct.toFixed(0)}% do preço avulso.`,
  ];
  if (table) {
    const q = syncQuoter(pc, marketplace, product, table);
    const segs = segmentsFromTable(table, settings);
    for (const n of [3, 5]) {
      const base = baseCosts({ production: cost.production * n, packaging: cost.packaging }, settings, pc.fixedCostsMonthly);
      const r = findPrice(segs, q, base, targetPct(settings), (p) => roundUpToEnding(p, settings.price_ending), {
        shippingAbove: marketplace === "mercadolivre" ? { threshold: table.params.free_shipping_min_price ?? 79, cost: product.ml_shipping_cost_manual } : undefined,
      });
      if (r.evaluation) {
        parts.push(
          `Kit com ${n} (uma embalagem): ${formatBRL(r.evaluation.price)} = ${formatBRL(r.evaluation.price / n)} por unidade (avulsa: ${formatBRL(
            single.price,
          )}), lucro de ${formatBRL(r.evaluation.profit)} por pedido.`,
        );
      }
    }
  }
  const kits = pc.catalog.kitItems.filter((k) => k.product_id === product.id).map((k) => pc.catalog.products.find((p) => p.id === k.kit_id)?.name);
  parts.push(kits.length ? `Kits cadastrados com este produto: ${kits.filter(Boolean).join(", ")}.` : "Considere cadastrar um kit.");
  return parts.join(" ");
}

/** Simulador: lucro em cada marketplace para um preço digitado. */
export async function simulate(pc: PricingContext, product: Product, price: number) {
  const cost = productCost(pc, product.id);
  const base = baseCosts(cost, pc.catalog.settings, pc.fixedCostsMonthly);
  return Promise.all(
    marketsOf(product).map(async (marketplace) => {
      const pricer = pricerFor(pc, marketplace, product);
      if (!pricer) return { marketplace, evaluation: null as Evaluation | null };
      const quote =
        pricer.usesApi || !pricer.table ? await pricer.quote(price) : syncQuoter(pc, marketplace, product, pricer.table)(price);
      return { marketplace, evaluation: evaluate(price, quote, base) };
    }),
  );
}


export interface VariantPrice {
  variant: VariantCost;
  prices: Partial<Record<Marketplace, { suggested: Evaluation | null; minimum: Evaluation | null }>>;
}

/**
 * Preço sugerido e mínimo de cada variação (quantidade × tamanho) em cada marketplace do produto.
 * Usa as tabelas de taxas (no Mercado Livre, a tabela de estimativa) para não fazer centenas de consultas à API.
 */
export function priceVariants(pc: PricingContext, product: Product, variants: VariantCost[]): VariantPrice[] {
  const settings = pc.catalog.settings;
  const round = (p: number) => roundUpToEnding(p, settings.price_ending);
  return variants.map((variant) => {
    const base = baseCosts({ production: variant.production, packaging: variant.packaging }, settings, pc.fixedCostsMonthly);
    const prices: VariantPrice["prices"] = {};
    if (variant.warning && variant.production === 0) return { variant, prices };
    for (const m of marketsOf(product)) {
      const table = pickTable(pc.feeTables, m, variantFor(m, product.ml_listing_type), pc.today);
      if (!table) continue;
      const q = syncQuoter(pc, m, product, table);
      const segs = segmentsFromTable(table, settings);
      const opts =
        m === "mercadolivre"
          ? { shippingAbove: { threshold: table.params.free_shipping_min_price ?? 79, cost: product.ml_shipping_cost_manual } }
          : {};
      prices[m] = {
        suggested: findPrice(segs, q, base, targetPct(settings), round, opts).evaluation,
        minimum: findPrice(segs, q, base, 0, ceilCents, opts).evaluation,
      };
    }
    return { variant, prices };
  });
}
