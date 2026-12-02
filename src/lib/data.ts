import "server-only";
import type { CostContext } from "./costs";
import { one, sql } from "./db";
import type { FeeTable, FeeTier } from "./fees/types";
import type { FixedCost, KitItem, Product, ProductSupply, Settings, Supply } from "./types";
import type { VariationValue } from "./variants";

type Row = Record<string, unknown>;

export async function loadSettings(): Promise<Settings> {
  const s = await one<Settings & Row>("select * from settings where id = 1");
  if (!s) throw new Error("Configurações não encontradas. Rode npm run db:migrate.");
  return s;
}

export async function loadFixedCosts(): Promise<FixedCost[]> {
  return sql<FixedCost & Row>("select * from fixed_costs order by name");
}

export async function loadSupplies(): Promise<Supply[]> {
  return sql<Supply & Row>("select * from supplies order by kind, name");
}

export async function loadProducts(): Promise<Product[]> {
  return sql<Product & Row>("select * from products order by is_kit, name");
}

export async function loadCatalog(): Promise<CostContext & { fixedCosts: FixedCost[]; settings: Settings }> {
  const [settings, supplies, products, productSupplies, kitItems, fixedCosts] = await Promise.all([
    loadSettings(),
    loadSupplies(),
    loadProducts(),
    sql<ProductSupply & Row>("select * from product_supplies"),
    sql<KitItem & Row>("select * from kit_items"),
    loadFixedCosts(),
  ]);
  return { settings, supplies, products, productSupplies, kitItems, fixedCosts };
}

export async function loadFeeTables(): Promise<FeeTable[]> {
  const [tables, tiers] = await Promise.all([
    sql<Omit<FeeTable, "tiers"> & Row>("select * from fee_tables order by marketplace, variant, version desc"),
    sql<FeeTier & Row>("select * from fee_tiers order by price_min"),
  ]);
  return tables.map((t) => ({ ...t, tiers: tiers.filter((x) => x.fee_table_id === t.id) }) as FeeTable);
}

export async function loadVariations(productId: string): Promise<VariationValue[]> {
  return sql<VariationValue & Row>(
    "select * from product_variation_values where product_id = $1 order by axis, position",
    [productId],
  );
}

export async function loadAllVariations(): Promise<VariationValue[]> {
  return sql<VariationValue & Row>("select * from product_variation_values order by product_id, axis, position");
}
