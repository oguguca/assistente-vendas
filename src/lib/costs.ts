import { round2 } from "./format";
import type { KitItem, Product, ProductSupply, Settings, Supply } from "./types";

export interface CostContext {
  products: Product[];
  supplies: Supply[];
  productSupplies: ProductSupply[];
  kitItems: KitItem[];
  settings: Pick<Settings, "hourly_rate">;
}

export interface CostBreakdown {
  /** Insumos de produção (R$). */
  supplies: number;
  /** Mão de obra: minutos × valor da hora (R$). */
  labor: number;
  /** Perda (% sobre insumos + mão de obra) (R$). */
  loss: number;
  /** Custo unitário de produção = insumos + mão de obra + perda. */
  production: number;
  /** Embalagem de envio (R$). Em kits, só a embalagem do próprio kit. */
  packaging: number;
  /** production + packaging */
  total: number;
  minutes: number;
  /** Avisos de cadastro incompleto. */
  warnings: string[];
}

function suppliesCost(
  productId: string,
  role: "producao" | "embalagem",
  ctx: CostContext,
  warnings: string[],
): number {
  let sum = 0;
  for (const ps of ctx.productSupplies) {
    if (ps.product_id !== productId || ps.role !== role) continue;
    const supply = ctx.supplies.find((s) => s.id === ps.supply_id);
    if (!supply) {
      warnings.push("Insumo da ficha técnica não encontrado.");
      continue;
    }
    sum += supply.unit_cost * ps.qty;
  }
  return sum;
}

/**
 * Custo unitário de um produto ou kit.
 *
 * Produto: insumos + mão de obra (min × valor/hora) + % de perda sobre esses dois.
 * Kit: soma do custo de produção dos itens × quantidade + insumos/minutos próprios do kit
 *      (ex.: montagem) com a perda do kit, e UMA única embalagem de envio (a do kit).
 */
export function computeCost(productId: string, ctx: CostContext, depth = 0): CostBreakdown {
  const warnings: string[] = [];
  const product = ctx.products.find((p) => p.id === productId);
  if (!product) {
    return { supplies: 0, labor: 0, loss: 0, production: 0, packaging: 0, total: 0, minutes: 0, warnings: ["Produto não encontrado."] };
  }
  if (depth > 3) {
    return { supplies: 0, labor: 0, loss: 0, production: 0, packaging: 0, total: 0, minutes: 0, warnings: ["Kit dentro de kit em excesso."] };
  }

  const hourly = ctx.settings.hourly_rate;
  let supplies = suppliesCost(productId, "producao", ctx, warnings);
  let minutes = product.production_minutes;
  let labor = (minutes / 60) * hourly;
  let loss = (supplies + labor) * (product.loss_pct / 100);
  let production = supplies + labor + loss;

  if (product.is_kit) {
    const items = ctx.kitItems.filter((k) => k.kit_id === productId);
    if (items.length === 0) warnings.push("Kit sem itens cadastrados.");
    for (const item of items) {
      const c = computeCost(item.product_id, ctx, depth + 1);
      supplies += c.supplies * item.qty;
      labor += c.labor * item.qty;
      loss += c.loss * item.qty;
      minutes += c.minutes * item.qty;
      production += c.production * item.qty;
      warnings.push(...c.warnings);
    }
  } else if (supplies === 0) {
    warnings.push("Ficha técnica sem insumos de produção.");
  }

  const packaging = suppliesCost(productId, "embalagem", ctx, warnings);
  if (packaging === 0 && depth === 0) warnings.push("Sem embalagem de envio cadastrada.");

  return {
    supplies: round2(supplies),
    labor: round2(labor),
    loss: round2(loss),
    production: round2(production),
    packaging: round2(packaging),
    total: round2(production + packaging),
    minutes,
    warnings: [...new Set(warnings)],
  };
}
