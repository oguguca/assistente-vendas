import type { Marketplace, Settings } from "../types";

export interface FeeTier {
  id?: string;
  fee_table_id?: string;
  label: string | null;
  price_min: number;
  price_max: number | null;
  commission_pct: number;
  fixed_fee: number;
  additional_pct: number;
  additional_cap: number | null;
  additional_label: string | null;
}

export interface FeeTableParams {
  /** Shopee: valor extra por item para vendedor CPF com alto volume. */
  cpf_high_volume_fee?: number;
  cpf_high_volume_rule?: string;
  /** Mercado Livre: a partir deste preço o frete grátis é pago pelo vendedor. */
  free_shipping_min_price?: number;
}

export interface FeeTable {
  id: string;
  marketplace: Marketplace;
  variant: string;
  version: number;
  valid_from: string;
  last_checked_at: string;
  source_urls: string[];
  is_estimate: boolean;
  notes: string | null;
  params: FeeTableParams;
  created_at?: string;
  created_by?: string | null;
  tiers: FeeTier[];
}

export type SellerProfile = Pick<
  Settings,
  | "shopee_seller_type"
  | "shopee_cpf_high_volume"
  | "shopee_affiliate_pct"
  | "tiktok_affiliate_pct"
  | "tiktok_zero_commission_start"
  | "tiktok_zero_commission_end"
>;

export interface FeeLine {
  label: string;
  amount: number;
  /** Percentual aplicado (quando a linha é percentual). */
  pct?: number;
}

export type FeeSource = "tabela" | "api" | "estimativa";

export interface FeeTableRef {
  id: string;
  version: number;
  variant: string;
  valid_from: string;
  last_checked_at: string;
  is_estimate: boolean;
  source_urls: string[];
}

export interface FeeQuote {
  marketplace: Marketplace;
  price: number;
  lines: FeeLine[];
  /** Total de taxas do marketplace (sem frete). */
  total: number;
  /** Frete pago pelo vendedor (Mercado Livre). */
  shipping: number;
  tierLabel: string | null;
  table: FeeTableRef | null;
  source: FeeSource;
  /** Data/hora da resposta da API (quando source = "api"). */
  fetchedAt?: string;
  notes: string[];
}

/** Trecho linear da taxa: taxa(P) = P × pct/100 + fixed, válido para min ≤ P ≤ max. */
export interface FeeSegment {
  min: number;
  max: number | null;
  pct: number;
  fixed: number;
  tierLabel: string | null;
}
