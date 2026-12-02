import { daysBetween, round2 } from "../format";
import type { Marketplace } from "../types";
import type { FeeLine, FeeQuote, FeeSegment, FeeTable, FeeTableRef, FeeTier, SellerProfile } from "./types";

export const FEE_SOURCES: Record<Marketplace, { label: string; url: string }[]> = {
  shopee: [{ label: "Shopee — taxas e comissões", url: "https://seller.shopee.com.br/edu/article/26839" }],
  tiktok: [
    { label: "TikTok Shop — comissões", url: "https://seller-br.tiktok.com/university/essay?knowledge_id=24428156307201" },
    { label: "TikTok Shop — Programa de Taxa de Envio", url: "https://seller-br.tiktok.com/university/essay?knowledge_id=5665577566734097" },
  ],
  mercadolivre: [
    { label: "Mercado Livre — custos de venda", url: "https://www.mercadolivre.com.br/landing/custos-de-venda" },
    { label: "Mercado Livre Developers — custos por vender", url: "https://developers.mercadolivre.com.br/pt_br/comissao-por-vender" },
  ],
};

export function tableRef(t: FeeTable): FeeTableRef {
  return {
    id: t.id,
    version: t.version,
    variant: t.variant,
    valid_from: t.valid_from,
    last_checked_at: t.last_checked_at,
    is_estimate: t.is_estimate,
    source_urls: t.source_urls,
  };
}

/**
 * Versão vigente numa data: maior valid_from ≤ data (empate: maior versão).
 */
export function pickTable(
  tables: FeeTable[],
  marketplace: Marketplace,
  variant: string,
  dateISO: string,
): FeeTable | null {
  const candidates = tables
    .filter((t) => t.marketplace === marketplace && t.variant === variant && t.valid_from <= dateISO)
    .sort((a, b) => (a.valid_from === b.valid_from ? b.version - a.version : a.valid_from < b.valid_from ? 1 : -1));
  return candidates[0] ?? null;
}

/** Variante da tabela: no Mercado Livre é o tipo de anúncio; nas demais, "padrao". */
export function variantFor(marketplace: Marketplace, mlListingType?: string): string {
  return marketplace === "mercadolivre" ? (mlListingType ?? "gold_special") : "padrao";
}

function sortedTiers(table: FeeTable): FeeTier[] {
  return [...table.tiers].sort((a, b) => a.price_min - b.price_min);
}

/** Faixa que se aplica ao preço (limite máximo inclusivo, preço em centavos). */
export function findTier(table: FeeTable, price: number): FeeTier | null {
  const p = round2(price);
  let found: FeeTier | null = null;
  for (const tier of sortedTiers(table)) {
    if (p + 1e-9 >= tier.price_min) found = tier;
  }
  return found;
}

function inZeroCommission(profile: SellerProfile, dateISO?: string): boolean {
  if (!dateISO || !profile.tiktok_zero_commission_start || !profile.tiktok_zero_commission_end) return false;
  return dateISO >= profile.tiktok_zero_commission_start && dateISO <= profile.tiktok_zero_commission_end;
}

function affiliatePct(marketplace: Marketplace, profile: SellerProfile): number {
  if (marketplace === "shopee") return profile.shopee_affiliate_pct || 0;
  if (marketplace === "tiktok") return profile.tiktok_affiliate_pct || 0;
  return 0;
}

function cpfExtra(table: FeeTable, profile: SellerProfile): number {
  if (table.marketplace !== "shopee") return 0;
  if (profile.shopee_seller_type !== "cpf" || !profile.shopee_cpf_high_volume) return 0;
  return table.params.cpf_high_volume_fee ?? 0;
}

export interface QuoteOptions {
  /** Data da venda (aaaa-mm-dd). Usada para o período de comissão zero do TikTok. */
  saleDate?: string;
  /** Considerar comissão de afiliado (padrão: sim, quando configurada). */
  includeAffiliate?: boolean;
  /** Quantidade de itens (taxas fixas são por item). Padrão 1. */
  quantity?: number;
}

/**
 * Calcula as taxas de UM item vendido pelo preço informado, usando uma tabela versionada.
 * Todas as linhas são arredondadas em centavos.
 */
export function quoteFromTable(
  table: FeeTable,
  price: number,
  profile: SellerProfile,
  opts: QuoteOptions = {},
): FeeQuote {
  const qty = opts.quantity ?? 1;
  const tier = findTier(table, price);
  const lines: FeeLine[] = [];
  const notes: string[] = [];

  if (!tier) {
    notes.push("Nenhuma faixa de taxa cobre este preço.");
  } else {
    const zero = table.marketplace === "tiktok" && inZeroCommission(profile, opts.saleDate);
    const commissionPct = zero ? 0 : tier.commission_pct;
    if (zero) notes.push("Período de comissão zero para novos vendedores.");
    lines.push({ label: "Comissão", pct: commissionPct, amount: round2((price * commissionPct) / 100) * qty });
    if (tier.fixed_fee > 0) lines.push({ label: "Taxa fixa por item", amount: round2(tier.fixed_fee * qty) });
    if (tier.additional_pct > 0) {
      let add = (price * tier.additional_pct) / 100;
      if (tier.additional_cap !== null && add > tier.additional_cap) {
        add = tier.additional_cap;
        notes.push(`${tier.additional_label ?? "Taxa adicional"} limitada a ${tier.additional_cap.toFixed(2).replace(".", ",")} por item.`);
      }
      lines.push({ label: tier.additional_label ?? "Taxa adicional", pct: tier.additional_pct, amount: round2(add) * qty });
    }
    const extra = cpfExtra(table, profile);
    if (extra > 0) lines.push({ label: "Adicional CPF (alto volume)", amount: round2(extra * qty) });
    const aff = opts.includeAffiliate === false ? 0 : affiliatePct(table.marketplace, profile);
    if (aff > 0) lines.push({ label: "Comissão de afiliado", pct: aff, amount: round2((price * aff) / 100) * qty });
  }

  if (table.is_estimate) notes.push("ESTIMATIVA — confirme no simulador do Mercado Livre.");

  return {
    marketplace: table.marketplace,
    price,
    lines,
    total: round2(lines.reduce((s, l) => s + l.amount, 0)),
    shipping: 0,
    tierLabel: tier?.label ?? null,
    table: tableRef(table),
    source: table.is_estimate ? "estimativa" : "tabela",
    notes,
  };
}

/**
 * Trechos lineares da taxa por item, usados pelo solver de preço.
 * A taxa adicional com teto (ex.: TikTok 6% até R$ 50) vira dois trechos.
 */
export function segmentsFromTable(
  table: FeeTable,
  profile: SellerProfile,
  opts: { includeAffiliate?: boolean } = {},
): FeeSegment[] {
  const tiers = sortedTiers(table);
  const aff = opts.includeAffiliate === false ? 0 : affiliatePct(table.marketplace, profile);
  const extra = cpfExtra(table, profile);
  const out: FeeSegment[] = [];

  tiers.forEach((tier, i) => {
    const next = tiers[i + 1];
    // Trechos contínuos: termina logo antes do início da próxima faixa.
    const max = next ? next.price_min - 0.001 : tier.price_max;
    const basePct = tier.commission_pct + aff;
    const baseFixed = tier.fixed_fee + extra;

    if (tier.additional_pct > 0 && tier.additional_cap !== null) {
      const capPrice = (tier.additional_cap * 100) / tier.additional_pct;
      if (capPrice > tier.price_min) {
        out.push({
          min: tier.price_min,
          max: max === null ? capPrice : Math.min(max, capPrice),
          pct: basePct + tier.additional_pct,
          fixed: baseFixed,
          tierLabel: tier.label,
        });
      }
      if (max === null || capPrice < max) {
        out.push({
          min: Math.max(tier.price_min, capPrice),
          max,
          pct: basePct,
          fixed: baseFixed + tier.additional_cap,
          tierLabel: tier.label,
        });
      }
    } else {
      out.push({ min: tier.price_min, max, pct: basePct + tier.additional_pct, fixed: baseFixed, tierLabel: tier.label });
    }
  });
  return out;
}

/** Preços em que a faixa muda (para avisos de "logo acima da mudança de faixa"). */
export function tierBoundaries(table: FeeTable): number[] {
  return sortedTiers(table)
    .map((t) => t.price_min)
    .filter((p) => p > 0);
}

export interface StaleInfo {
  table: FeeTable;
  days: number;
}

/** Tabelas vigentes cuja última conferência passou do limite (padrão 30 dias). */
export function staleTables(current: FeeTable[], todayISO: string, maxDays: number): StaleInfo[] {
  return current
    .map((table) => ({ table, days: daysBetween(table.last_checked_at, todayISO) }))
    .filter((s) => s.days > maxDays);
}

/** Todas as versões vigentes hoje (uma por marketplace/variante). */
export function currentTables(tables: FeeTable[], todayISO: string): FeeTable[] {
  const keys = new Set(tables.map((t) => `${t.marketplace}|${t.variant}`));
  const out: FeeTable[] = [];
  for (const key of keys) {
    const [m, v] = key.split("|") as [Marketplace, string];
    const t = pickTable(tables, m, v, todayISO);
    if (t) out.push(t);
  }
  return out;
}
