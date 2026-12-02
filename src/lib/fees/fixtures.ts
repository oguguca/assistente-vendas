import type { FeeTable, SellerProfile } from "./types";

/** Tabelas iguais à carga inicial (02/12/2026), usadas nos testes. */
export const SHOPEE_V1: FeeTable = {
  id: "shopee-1",
  marketplace: "shopee",
  variant: "padrao",
  version: 1,
  valid_from: "2026-10-01",
  last_checked_at: "2026-12-02",
  source_urls: ["https://seller.shopee.com.br/edu/article/26839"],
  is_estimate: false,
  notes: null,
  params: { cpf_high_volume_fee: 3 },
  tiers: [
    { label: "Até R$ 79,99", price_min: 0, price_max: 79.99, commission_pct: 20, fixed_fee: 4.5, additional_pct: 0, additional_cap: null, additional_label: null },
    { label: "R$ 80,00 a R$ 99,99", price_min: 80, price_max: 99.99, commission_pct: 14, fixed_fee: 16, additional_pct: 0, additional_cap: null, additional_label: null },
    { label: "R$ 100,00 a R$ 199,99", price_min: 100, price_max: 199.99, commission_pct: 14, fixed_fee: 20, additional_pct: 0, additional_cap: null, additional_label: null },
    { label: "R$ 200,00 ou mais", price_min: 200, price_max: null, commission_pct: 14, fixed_fee: 26, additional_pct: 0, additional_cap: null, additional_label: null },
  ],
};

export const TIKTOK_V1: FeeTable = {
  id: "tiktok-1",
  marketplace: "tiktok",
  variant: "padrao",
  version: 1,
  valid_from: "2026-07-15",
  last_checked_at: "2026-12-02",
  source_urls: [],
  is_estimate: false,
  notes: null,
  params: {},
  tiers: [
    { label: "Abaixo de R$ 50,00", price_min: 0, price_max: 49.99, commission_pct: 10, fixed_fee: 4, additional_pct: 6, additional_cap: 50, additional_label: "Programa de Taxa de Envio" },
    { label: "R$ 50,00 ou mais", price_min: 50, price_max: null, commission_pct: 6, fixed_fee: 6, additional_pct: 6, additional_cap: 50, additional_label: "Programa de Taxa de Envio" },
  ],
};

export const ML_ESTIMATE: FeeTable = {
  id: "ml-1",
  marketplace: "mercadolivre",
  variant: "gold_special",
  version: 1,
  valid_from: "2026-12-02",
  last_checked_at: "2026-12-02",
  source_urls: [],
  is_estimate: true,
  notes: null,
  params: { free_shipping_min_price: 79 },
  tiers: [
    { label: "Abaixo de R$ 12,50", price_min: 0, price_max: 12.49, commission_pct: 12, fixed_fee: 0, additional_pct: 50, additional_cap: null, additional_label: "Custo fixo (50% do preço)" },
    { label: "R$ 12,50 a R$ 28,99", price_min: 12.5, price_max: 28.99, commission_pct: 12, fixed_fee: 6.25, additional_pct: 0, additional_cap: null, additional_label: null },
    { label: "R$ 29,00 a R$ 49,99", price_min: 29, price_max: 49.99, commission_pct: 12, fixed_fee: 6.5, additional_pct: 0, additional_cap: null, additional_label: null },
    { label: "R$ 50,00 a R$ 78,99", price_min: 50, price_max: 78.99, commission_pct: 12, fixed_fee: 6.75, additional_pct: 0, additional_cap: null, additional_label: null },
    { label: "R$ 79,00 ou mais", price_min: 79, price_max: null, commission_pct: 12, fixed_fee: 0, additional_pct: 0, additional_cap: null, additional_label: null },
  ],
};

export const PROFILE: SellerProfile = {
  shopee_seller_type: "cnpj",
  shopee_cpf_high_volume: false,
  shopee_affiliate_pct: 0,
  tiktok_affiliate_pct: 0,
  tiktok_zero_commission_start: null,
  tiktok_zero_commission_end: null,
};
