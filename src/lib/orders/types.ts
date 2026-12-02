import type { Marketplace } from "../types";

export type OrderStatus = "a_produzir" | "produzido" | "enviado" | "entregue" | "devolvido" | "cancelado";

export const ORDER_STATUS: { value: OrderStatus; label: string }[] = [
  { value: "a_produzir", label: "A produzir" },
  { value: "produzido", label: "Produzido" },
  { value: "enviado", label: "Enviado" },
  { value: "entregue", label: "Entregue" },
  { value: "devolvido", label: "Devolvido" },
  { value: "cancelado", label: "Cancelado" },
];

export const STATUS_LABEL = Object.fromEntries(ORDER_STATUS.map((s) => [s.value, s.label])) as Record<OrderStatus, string>;

export interface NormalizedItem {
  sku: string | null;
  external_item_id: string | null;
  title: string | null;
  qty: number;
  /** Preço unitário após desconto do vendedor. */
  unit_price: number;
}

export interface NormalizedOrder {
  marketplace: Marketplace;
  external_id: string;
  /** ISO 8601 */
  order_date: string;
  status: OrderStatus | null;
  buyer_name: string | null;
  items: NormalizedItem[];
  items_total: number;
  seller_discount: number;
  /** Taxas reais cobradas (sem frete). null = não informado. */
  fee_actual: number | null;
  fee_actual_detail: Record<string, number> | null;
  shipping_seller_actual: number | null;
  net_received: number | null;
  raw: unknown;
}

export interface Order {
  id: string;
  marketplace: Marketplace;
  external_id: string;
  order_date: string;
  status: OrderStatus;
  buyer_name: string | null;
  items_total: number;
  seller_discount: number;
  fee_actual: number | null;
  fee_actual_detail: Record<string, number> | null;
  shipping_seller_actual: number | null;
  net_received: number | null;
  fee_expected: number | null;
  fee_expected_detail: { lines: { label: string; amount: number; pct?: number }[]; notes: string[]; source: string; tierLabel: string | null } | null;
  shipping_seller_expected: number | null;
  fee_table_id: string | null;
  fee_diff: number | null;
  fee_flagged: boolean;
  fee_reviewed: boolean;
  cost_snapshot: { production: number; packaging: number; fixedShare: number; reserve: number; tax: number } | null;
  profit_expected: number | null;
  profit_actual: number | null;
  source: "api" | "import" | "manual";
  notes: string | null;
  stock_produced: boolean;
  stock_shipped: boolean;
  synced_at: string | null;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  external_item_id: string | null;
  sku: string | null;
  title: string | null;
  qty: number;
  unit_price: number;
}
