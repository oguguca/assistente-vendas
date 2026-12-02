import "server-only";
import { sql } from "../db";
import { formatBRL, formatPct } from "../format";
import { loadPricingContext, priceProduct, productCost, type MarketplacePricing, type PricingContext } from "../pricing/service";
import type { Product } from "../types";

export async function loadCrafts(): Promise<{ id: string; name: string }[]> {
  return sql<{ id: string; name: string }>("select id, name from craft_capabilities order by name");
}

function pricingText(p: MarketplacePricing): string {
  if (p.infeasible) return `  - ${p.label}: INVIÁVEL (${p.infeasible})`;
  if (!p.suggested) return `  - ${p.label}: sem cálculo`;
  const src =
    p.source === "api"
      ? "taxa da API oficial do Mercado Livre"
      : `tabela versão ${p.table?.version}${p.table?.is_estimate ? " (ESTIMATIVA)" : ""} conferida em ${p.table?.last_checked_at}`;
  const lines = [
    `  - ${p.label}: preço sugerido ${formatBRL(p.suggested.price)} (lucro ${formatBRL(p.suggested.profit)}, margem ${formatPct(p.suggested.marginPct)}, taxas ${formatBRL(p.suggested.fees + p.suggested.shipping)}); preço mínimo ${formatBRL(p.minimum?.price)}; ${src}`,
  ];
  if (p.listed) lines.push(`    preço anunciado ${formatBRL(p.listed.price)}: lucro ${formatBRL(p.listed.profit)}, margem ${formatPct(p.listed.marginPct)}`);
  for (const w of p.warnings) lines.push(`    aviso: ${w.text}`);
  if (p.kitHint) lines.push(`    kit (calculado pelo sistema): ${p.kitHint}`);
  return lines.join("\n");
}

export async function productBlock(pc: PricingContext, product: Product): Promise<string> {
  const cost = productCost(pc, product.id);
  const pricing = await priceProduct(pc, product);
  return [
    `PRODUTO: ${product.name} (SKU ${product.sku}${product.is_kit ? ", kit" : ""}${product.original_art ? ", arte própria" : ", ATENÇÃO: arte possivelmente de terceiros"})`,
    `  custo unitário: produção ${formatBRL(cost.production)} + embalagem ${formatBRL(cost.packaging)} = ${formatBRL(cost.total)}`,
    ...pricing.map(pricingText),
  ].join("\n");
}

/** Contexto completo para o chat: catálogo, preços do motor e vendas recentes. */
export async function shopContext(): Promise<string> {
  const pc = await loadPricingContext();
  const s = pc.catalog.settings;
  const products = pc.catalog.products.filter((p) => p.active).slice(0, 15);
  const blocks: string[] = [];
  for (const p of products) blocks.push(await productBlock(pc, p));
  const crafts = await loadCrafts();
  const sales = await sql<{ marketplace: string; pedidos: number; faturamento: number; lucro: number }>(
    `select marketplace, count(*)::int as pedidos, coalesce(sum(items_total),0) as faturamento,
            coalesce(sum(coalesce(profit_actual, profit_expected)),0) as lucro
       from orders where order_date >= now() - interval '30 days' and status <> 'cancelado' group by marketplace`,
  );
  return [
    `CONFIGURAÇÕES: margem desejada ${formatPct(s.desired_margin_pct)}, margem de segurança ${formatPct(s.safety_margin_pct)}, imposto ${s.tax_mode === "percent" ? formatPct(s.tax_percent) : `MEI ${formatBRL(s.mei_monthly)}/mês`}, valor da hora ${formatBRL(s.hourly_rate)}.`,
    `O QUE A GRÁFICA FABRICA: ${crafts.map((c) => c.name).join("; ")}.`,
    `VENDAS DOS ÚLTIMOS 30 DIAS: ${sales.length ? sales.map((r) => `${r.marketplace}: ${r.pedidos} pedidos, ${formatBRL(r.faturamento)}, lucro ${formatBRL(r.lucro)}`).join("; ") : "nenhuma ainda"}.`,
    `PRODUTOS E PREÇOS CALCULADOS PELO MOTOR DE TAXAS DO SISTEMA:`,
    ...blocks,
  ].join("\n");
}
