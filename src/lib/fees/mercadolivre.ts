import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { round2 } from "../format";
import type { Product } from "../types";
import { quoteFromTable, tableRef } from "./engine";
import type { FeeQuote, FeeTable, SellerProfile } from "./types";

const API = "https://api.mercadolibre.com";
/** Reaproveita respostas da API por este tempo para não repetir consultas iguais. */
const CACHE_HOURS = 12;

export interface MlContext {
  db: SupabaseClient;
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
  const cached = await ctx.db
    .from("ml_fee_quotes")
    .select("sale_fee_amount, percentage_fee, fixed_fee, created_at")
    .eq("price", price)
    .eq("category_id", args.categoryId)
    .eq("listing_type_id", args.listingType)
    .eq("logistic_type", args.logisticType)
    .eq("shipping_mode", args.shippingMode)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (cached.data) {
    return {
      saleFee: Number(cached.data.sale_fee_amount),
      pct: Number(cached.data.percentage_fee),
      fixed: Number(cached.data.fixed_fee),
      fetchedAt: cached.data.created_at,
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
  await ctx.db.from("ml_fee_quotes").insert({
    price,
    category_id: args.categoryId,
    listing_type_id: args.listingType,
    logistic_type: args.logisticType,
    shipping_mode: args.shippingMode,
    sale_fee_amount: result.saleFee,
    percentage_fee: result.pct,
    fixed_fee: result.fixed,
    response: item,
  });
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
  const cached = await ctx.db
    .from("ml_shipping_quotes")
    .select("seller_cost, created_at")
    .eq("dimensions", dimensions)
    .eq("price", p)
    .eq("listing_type_id", product.ml_listing_type)
    .eq("logistic_type", product.ml_logistic_type)
    .eq("shipping_mode", product.ml_shipping_mode)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (cached.data) return { cost: Number(cached.data.seller_cost), fetchedAt: cached.data.created_at };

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
  await ctx.db.from("ml_shipping_quotes").insert({
    product_id: product.id,
    price: p,
    dimensions,
    listing_type_id: product.ml_listing_type,
    logistic_type: product.ml_logistic_type,
    shipping_mode: product.ml_shipping_mode,
    seller_cost: cost,
    response: body,
  });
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
