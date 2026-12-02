import "server-only";
import { computeCost } from "../costs";
import { loadCatalog, loadFeeTables } from "../data";
import { pool, sql } from "../db";
import { pickTable, quoteFromTable, tableRef, variantFor } from "../fees/engine";
import { quoteMercadoLivre, type MlContext } from "../fees/mercadolivre";
import type { FeeLine, FeeQuote, FeeTable } from "../fees/types";
import { round2, todayISO } from "../format";
import { getMlAuth } from "../integrations/ml-auth";
import type { Order, OrderItem } from "../orders/types";
import { compareFees, suggestForTier, tierMinFor, type FeePoint, type TierSuggestion } from "./rules";

type OrderRow = Order & { items: OrderItem[] };

async function loadOrders(ids?: string[]): Promise<OrderRow[]> {
  const where = ids ? "where o.id = any($1::uuid[])" : "where o.order_date >= now() - interval '120 days'";
  return sql<OrderRow & Record<string, unknown>>(
    `select o.*, coalesce((select json_agg(oi) from order_items oi where oi.order_id = o.id), '[]'::json) as items
       from orders o ${where}`,
    ids ? [ids] : [],
  );
}

/**
 * Calcula a taxa PREVISTA de cada pedido com a versão da tabela vigente na data da venda
 * (ou a API do Mercado Livre), compara com a taxa REAL e grava diferença, alerta e lucros.
 * Retorna quantos pedidos ficaram com taxa divergente.
 */
export async function reconcileOrders(ids?: string[]): Promise<number> {
  if (ids && ids.length === 0) return 0;
  const [catalog, tables, orders, auth] = await Promise.all([loadCatalog(), loadFeeTables(), loadOrders(ids), getMlAuth().catch(() => null)]);
  const s = catalog.settings;
  const fixedMonthly = catalog.fixedCosts.reduce((t, c) => t + Number(c.monthly_amount), 0);
  const perOrders = Math.max(1, s.estimated_orders_month);
  const ml: MlContext = { db: pool(), token: auth?.token ?? null, sellerId: auth?.sellerId ?? null, estimateTable: null, profile: s };
  let flaggedCount = 0;

  for (const o of orders) {
    if (o.status === "cancelado") {
      await sql(
        `update orders set fee_expected = null, fee_expected_detail = null, shipping_seller_expected = null, fee_table_id = null,
                fee_diff = null, fee_flagged = false, profit_expected = null, profit_actual = null, cost_snapshot = null where id = $1`,
        [o.id],
      );
      continue;
    }
    const saleDate = todayISO(new Date(o.order_date));
    const lines: FeeLine[] = [];
    const notes: string[] = [];
    let shippingExpected = 0;
    let table: FeeTable | null = null;
    let source: FeeQuote["source"] = "tabela";
    let tierLabel: string | null = null;
    let missing = false;

    for (const it of o.items) {
      const product = catalog.products.find((p) => p.id === it.product_id);
      const variant = variantFor(o.marketplace, product?.ml_listing_type);
      table = pickTable(tables, o.marketplace, variant, saleDate);
      let q: FeeQuote | null = null;
      if (o.marketplace === "mercadolivre" && product) {
        q = await quoteMercadoLivre({ ...ml, estimateTable: table }, product, it.unit_price);
        q = { ...q, lines: q.lines.map((l) => ({ ...l, amount: round2(l.amount * it.qty) })), total: round2(q.total * it.qty) };
        shippingExpected = Math.max(shippingExpected, q.shipping);
      } else if (table) {
        q = quoteFromTable(table, it.unit_price, s, { saleDate, quantity: it.qty });
      }
      if (!q) {
        missing = true;
        notes.push(`Sem tabela de taxas vigente em ${saleDate}.`);
        continue;
      }
      source = q.source;
      tierLabel = q.tierLabel;
      notes.push(...q.notes);
      for (const l of q.lines) {
        const same = lines.find((x) => x.label === l.label);
        if (same) same.amount = round2(same.amount + l.amount);
        else lines.push({ ...l });
      }
    }

    const feeExpected = missing && lines.length === 0 ? null : round2(lines.reduce((t, l) => t + l.amount, 0));

    // Custos do pedido (custo atual dos produtos)
    let production = 0;
    let packaging = 0;
    for (const it of o.items) {
      if (!it.product_id) continue;
      const c = computeCost(it.product_id, catalog);
      production += c.production * it.qty;
      packaging += c.packaging * it.qty;
    }
    const fixedShare = fixedMonthly / perOrders;
    const reserve = ((production + packaging) * s.returns_reserve_pct) / 100;
    const tax = (s.tax_mode === "percent" ? (o.items_total * s.tax_percent) / 100 : 0) + (s.tax_mode === "mei_fixed" ? s.mei_monthly / perOrders : 0);
    const costs = production + packaging + fixedShare + reserve + tax;
    const hasUnlinked = o.items.some((it) => !it.product_id);
    if (hasUnlinked) notes.push("Há item sem produto vinculado: custo e lucro ficam incompletos.");

    const profitExpected = feeExpected === null ? null : round2(o.items_total - feeExpected - shippingExpected - costs);
    const shipActual = o.shipping_seller_actual ?? shippingExpected;
    const profitActual = o.fee_actual === null ? null : round2(o.items_total - o.fee_actual - shipActual - costs);

    let diff: number | null = null;
    let flagged = false;
    if (feeExpected !== null && o.fee_actual !== null) {
      const fee = compareFees(feeExpected, o.fee_actual, { abs: s.diff_alert_abs, pct: s.diff_alert_pct });
      diff = fee.diff;
      flagged = fee.flagged;
      if (o.marketplace === "mercadolivre" && o.shipping_seller_actual !== null) {
        const ship = compareFees(shippingExpected, o.shipping_seller_actual, { abs: s.diff_alert_abs, pct: s.diff_alert_pct });
        if (ship.flagged) {
          flagged = true;
          diff = round2(diff + ship.diff);
          notes.push(`Frete pago pelo vendedor diferente do previsto (${ship.diff > 0 ? "+" : ""}${ship.diff.toFixed(2).replace(".", ",")}).`);
        }
      }
    }
    if (flagged) flaggedCount++;

    await sql(
      `update orders set
         fee_expected = $2, fee_expected_detail = $3, shipping_seller_expected = $4, fee_table_id = $5,
         fee_diff = $6, fee_flagged = $7,
         fee_reviewed = case when $7 and (fee_diff is distinct from $6) then false else fee_reviewed end,
         cost_snapshot = $8, profit_expected = $9, profit_actual = $10
       where id = $1`,
      [
        o.id,
        feeExpected,
        JSON.stringify({ lines, notes: [...new Set(notes)], source, tierLabel }),
        o.marketplace === "mercadolivre" ? round2(shippingExpected) : null,
        source === "api" || !table ? null : tableRef(table).id,
        diff,
        flagged,
        JSON.stringify({ production: round2(production), packaging: round2(packaging), fixedShare: round2(fixedShare), reserve: round2(reserve), tax: round2(tax) }),
        profitExpected,
        profitActual,
      ],
    );
  }
  return flaggedCount;
}

/** Sugestões de atualização das tabelas a partir dos pedidos com taxa divergente. */
export async function feeSuggestions(): Promise<TierSuggestion[]> {
  const [catalog, tables, orders] = await Promise.all([
    loadCatalog(),
    loadFeeTables(),
    sql<OrderRow & Record<string, unknown>>(
      `select o.*, coalesce((select json_agg(oi) from order_items oi where oi.order_id = o.id), '[]'::json) as items
         from orders o
        where o.fee_flagged and not o.fee_reviewed and o.fee_actual is not null and o.status <> 'cancelado'
          and o.fee_table_id is not null`,
    ),
  ]);
  const groups = new Map<string, { table: FeeTable; tierMin: number; points: FeePoint[] }>();
  for (const o of orders) {
    if (o.items.length !== 1 || o.items[0].qty !== 1) continue; // só pedidos de 1 unidade dão um ponto limpo
    const table = tables.find((t) => t.id === o.fee_table_id);
    if (!table) continue;
    const price = o.items[0].unit_price;
    const tierMin = tierMinFor(table, price);
    if (tierMin === null) continue;
    const key = `${table.id}|${tierMin}`;
    const g = groups.get(key) ?? { table, tierMin, points: [] };
    g.points.push({ price, fee: o.fee_actual!, orderId: o.id });
    groups.set(key, g);
  }
  const out: TierSuggestion[] = [];
  for (const g of groups.values()) {
    const sgt = suggestForTier(g.table, g.tierMin, g.points, catalog.settings);
    if (sgt) out.push(sgt);
  }
  return out;
}
