import "server-only";
import type { Queryable } from "../db";
import { round2 } from "../format";
import type { Product } from "../types";
import { quoteFromTable, tableRef } from "./engine";
import type { FeeQuote, FeeTable, SellerProfile } from "./types";

const API = "https://api.mercadolibre.com";
/** Reaproveita respostas da API por este tempo para não repetir consultas iguais. */
const CACHE_HOURS = 12;

export interface MlContext {
  db: Queryable;
  /** Token OAuth do Mercado Livre (null = API não configurada). */
  token: string | null;
  sellerId: string | null;
  /** Tabela manual (ESTIMATIVA) usada como plano B e para o limite do frete grátis. */
  estimateTable: FeeTable | null;
  profile: SellerProfile;
}

interface ListingPriceResult {
  saleFee: number;
  pct: number;
  fixed: number;
  fetchedAt: string;
}

async function getJson(url: string, token: string | null): Promise<unknown> {
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Mercado Livre respondeu ${res.status} em ${new URL(url).pathname}`);
  return res.json();
}

/**
 * GET /sites/MLB/listing_prices — sempre com logistic_type e shipping_mode,
 * senão o custo fixo retornado não bate com o cobrado.
 */
export async function fetchListingPrice(
  ctx: MlContext,
  args: { price: number; categoryId: string; listingType: string; logisticType: string; shippingMode: string },
): Promise<ListingPriceResult> {
  const price = round2(args.price);
  const since = new Date(Date.now() - CACHE_HOURS * 3_600_000).toISOString();
  const { rows: cachedRows } = await ctx.db.query<{ sale_fee_amount: number; percentage_fee: number; fixed_fee: number; created_at: string }>(
    `select sale_fee_amount, percentage_fee, fixed_fee, created_at from ml_fee_quotes
      where price = $1 and category_id = $2 and listing_type_id = $3 and logistic_type = $4 and shipping_mode = $5
        and created_at >= $6
      order by created_at desc limit 1`,
    [price, args.categoryId, args.listingType, args.logisticType, args.shippingMode, since],
  );
  const cached = cachedRows[0];
  if (cached) {
    return {
      saleFee: Number(cached.sale_fee_amount),
      pct: Number(cached.percentage_fee),
      fixed: Number(cached.fixed_fee),
      fetchedAt: cached.created_at,
    };
  }

  const qs = new URLSearchParams({
    price: price.toFixed(2),
    category_id: args.categoryId,
    listing_type_id: args.listingType,
    logistic_type: args.logisticType,
    shipping_mode: args.shippingMode,
  });
  const body = await getJson(`${API}/sites/MLB/listing_prices?${qs}`, ctx.token);
  const list = (Array.isArray(body) ? body : [body]) as Record<string, unknown>[];
  const item = list.find((x) => x.listing_type_id === args.listingType) ?? list[0];
  if (!item || typeof item.sale_fee_amount !== "number") {
    throw new Error("Resposta inesperada da API listing_prices.");
  }
  const details = (item.sale_fee_details ?? {}) as Record<string, number>;
  const result: ListingPriceResult = {
    saleFee: item.sale_fee_amount,
    pct: Number(details.percentage_fee ?? details.meli_percentage_fee ?? 0),
    fixed: Number(details.fixed_fee ?? 0),
    fetchedAt: new Date().toISOString(),
  };
  await ctx.db.query(
    `insert into ml_fee_quotes (price, category_id, listing_type_id, logistic_type, shipping_mode,
                                sale_fee_amount, percentage_fee, fixed_fee, response)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [price, args.categoryId, args.listingType, args.logisticType, args.shippingMode, result.saleFee, result.pct, result.fixed, JSON.stringify(item)],
  );
  return result;
}

/** "AxLxC,peso" no formato do Mercado Livre (cm inteiros, gramas). */
export function mlDimensions(p: Pick<Product, "pkg_height_cm" | "pkg_width_cm" | "pkg_length_cm" | "weight_g">): string | null {
  const dims = [p.pkg_height_cm, p.pkg_width_cm, p.pkg_length_cm].map((n) => Math.max(1, Math.ceil(n)));
  if (!p.weight_g || !p.pkg_length_cm || !p.pkg_width_cm) return null;
  return `${dims[0]}x${dims[1]}x${dims[2]},${Math.ceil(p.weight_g)}`;
}

/**
 * Custo do frete grátis pago pelo vendedor:
 * GET /users/{seller_id}/shipping_options/free com dimensões e peso.
 */
export async function fetchSellerShippingCost(
  ctx: MlContext,
  product: Product,
  price: number,
): Promise<{ cost: number; fetchedAt: string } | null> {
  if (!ctx.token || !ctx.sellerId) return null;
  const dimensions = mlDimensions(product);
  if (!dimensions) return null;
  const p = round2(price);
  const since = new Date(Date.now() - CACHE_HOURS * 3_600_000).toISOString();
  const { rows: shipRows } = await ctx.db.query<{ seller_cost: number; created_at: string }>(
    `select seller_cost, created_at from ml_shipping_quotes
      where dimensions = $1 and price = $2 and listing_type_id = $3 and logistic_type = $4 and shipping_mode = $5
        and created_at >= $6
      order by created_at desc limit 1`,
    [dimensions, p, product.ml_listing_type, product.ml_logistic_type, product.ml_shipping_mode, since],
  );
  if (shipRows[0]) return { cost: Number(shipRows[0].seller_cost), fetchedAt: shipRows[0].created_at };

  const qs = new URLSearchParams({
    dimensions,
    verbose: "true",
    item_price: p.toFixed(2),
    listing_type_id: product.ml_listing_type,
    mode: product.ml_shipping_mode,
    condition: "new",
    logistic_type: product.ml_logistic_type,
  });
  const body = (await getJson(`${API}/users/${ctx.sellerId}/shipping_options/free?${qs}`, ctx.token)) as {
    coverage?: { all_country?: { list_cost?: number } };
  };
  const cost = body.coverage?.all_country?.list_cost;
  if (typeof cost !== "number") return null;
  await ctx.db.query(
    `insert into ml_shipping_quotes (product_id, price, dimensions, listing_type_id, logistic_type, shipping_mode, seller_cost, response)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [product.id, p, dimensions, product.ml_listing_type, product.ml_logistic_type, product.ml_shipping_mode, cost, JSON.stringify(body)],
  );
  return { cost, fetchedAt: new Date().toISOString() };
}

function freeShippingMin(ctx: MlContext): number {
  return ctx.estimateTable?.params.free_shipping_min_price ?? 79;
}

/**
 * Taxa do Mercado Livre para um produto a um preço:
 * 1) API oficial listing_prices (+ frete pago pelo vendedor pela API de envio);
 * 2) se a API não estiver disponível, tabela manual marcada como ESTIMATIVA.
 */
export async function quoteMercadoLivre(ctx: MlContext, product: Product, price: number): Promise<FeeQuote> {
  const notes: string[] = [];
  const paysShipping = price >= freeShippingMin(ctx);

  if (product.ml_category_id) {
    try {
      const lp = await fetchListingPrice(ctx, {
        price,
        categoryId: product.ml_category_id,
        listingType: product.ml_listing_type,
        logisticType: product.ml_logistic_type,
        shippingMode: product.ml_shipping_mode,
      });
      let shipping = 0;
      if (paysShipping) {
        const ship = await fetchSellerShippingCost(ctx, product, price).catch(() => null);
        if (ship) {
          shipping = ship.cost;
        } else {
          shipping = product.ml_shipping_cost_manual;
          notes.push("Frete pago pelo vendedor ESTIMADO (valor manual do produto). Conecte a API para o valor real.");
        }
      }
      const commission = round2(lp.saleFee - lp.fixed);
      return {
        marketplace: "mercadolivre",
        price,
        lines: [
          { label: "Tarifa de venda", pct: lp.pct, amount: commission },
          ...(lp.fixed > 0 ? [{ label: "Custo fixo", amount: round2(lp.fixed) }] : []),
        ],
        total: round2(lp.saleFee),
        shipping: round2(shipping),
        tierLabel: product.ml_listing_type === "gold_pro" ? "Premium" : "Clássico",
        table: null,
        source: "api",
        fetchedAt: lp.fetchedAt,
        notes,
      };
    } catch (e) {
      notes.push(`API do Mercado Livre indisponível (${(e as Error).message}). Usando estimativa.`);
    }
  } else {
    notes.push("Cadastre a categoria do Mercado Livre (ex.: MLB1234) no produto para usar a API oficial.");
  }

  if (!ctx.estimateTable) {
    return {
      marketplace: "mercadolivre",
      price,
      lines: [],
      total: 0,
      shipping: 0,
      tierLabel: null,
      table: null,
      source: "estimativa",
      notes: [...notes, "Sem tabela de estimativa do Mercado Livre cadastrada."],
    };
  }
  const q = quoteFromTable(ctx.estimateTable, price, ctx.profile);
  return {
    ...q,
    shipping: paysShipping ? round2(product.ml_shipping_cost_manual) : 0,
    table: tableRef(ctx.estimateTable),
    source: "estimativa",
    notes: [...notes, ...q.notes, ...(paysShipping ? ["Frete pago pelo vendedor ESTIMADO (valor manual do produto)."] : [])],
  };
}
