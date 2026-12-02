export type Marketplace = "shopee" | "tiktok" | "mercadolivre";

export const MARKETPLACES: Marketplace[] = ["shopee", "mercadolivre", "tiktok"];

export const MARKETPLACE_LABEL: Record<Marketplace, string> = {
  shopee: "Shopee",
  mercadolivre: "Mercado Livre",
  tiktok: "TikTok Shop",
};

export type SupplyKind = "producao" | "embalagem";

export interface Settings {
  id: 1;
  tax_mode: "percent" | "mei_fixed";
  tax_percent: number;
  mei_monthly: number;
  estimated_orders_month: number;
  desired_margin_pct: number;
  hourly_rate: number;
  returns_reserve_pct: number;
  safety_margin_pct: number;
  price_ending: "90" | "99";
  low_margin_kit_pct: number;
  diff_alert_abs: number;
  diff_alert_pct: number;
  fee_check_max_days: number;
  shopee_seller_type: "cnpj" | "cpf";
  shopee_cpf_high_volume: boolean;
  shopee_affiliate_pct: number;
  tiktok_affiliate_pct: number;
  tiktok_zero_commission_start: string | null;
  tiktok_zero_commission_end: string | null;
  updated_at?: string;
}

export interface FixedCost {
  id: string;
  name: string;
  monthly_amount: number;
  is_example: boolean;
}

export interface Supply {
  id: string;
  name: string;
  kind: SupplyKind;
  unit: string;
  price_paid: number;
  qty_purchased: number;
  unit_cost: number;
  stock: number;
  min_stock: number;
  is_example: boolean;
  notes: string | null;
  purchase_url: string | null;
  price_updated_at: string;
  photo_url: string | null;
}

export type MlListingType = "gold_special" | "gold_pro";

export interface Product {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  photo_url: string | null;
  is_kit: boolean;
  original_art: boolean;
  category_shopee: string | null;
  category_tiktok: string | null;
  ml_category_id: string | null;
  weight_g: number;
  pkg_length_cm: number;
  pkg_width_cm: number;
  pkg_height_cm: number;
  stock: number;
  min_stock: number;
  production_minutes: number;
  loss_pct: number;
  ml_listing_type: MlListingType;
  ml_logistic_type: string;
  ml_shipping_mode: string;
  ml_shipping_cost_manual: number;
  active: boolean;
  is_example: boolean;
  marketplaces: Marketplace[];
  is_custom: boolean;
  cost_basis: "unidade" | "folha";
  sheet_width_cm: number;
  sheet_height_cm: number;
  sheet_gap_mm: number;
  setup_minutes: number;
}

export interface ProductSupply {
  id?: string;
  product_id: string;
  supply_id: string;
  role: SupplyKind;
  qty: number;
}

export interface KitItem {
  kit_id: string;
  product_id: string;
  qty: number;
}
