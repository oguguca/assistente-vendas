import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CostContext } from "./costs";
import type { FeeTable, FeeTier } from "./fees/types";
import type { FixedCost, KitItem, Product, ProductSupply, Settings, Supply } from "./types";

function must<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Erro ao carregar ${what}: ${res.error.message}`);
  return res.data as T;
}

export async function loadSettings(db: SupabaseClient): Promise<Settings> {
  return must(await db.from("settings").select("*").eq("id", 1).single(), "configurações");
}

export async function loadFixedCosts(db: SupabaseClient): Promise<FixedCost[]> {
  return must(await db.from("fixed_costs").select("*").order("name"), "custos fixos");
}

export async function loadSupplies(db: SupabaseClient): Promise<Supply[]> {
  return must(await db.from("supplies").select("*").order("kind").order("name"), "insumos");
}

export async function loadCatalog(db: SupabaseClient): Promise<CostContext & { fixedCosts: FixedCost[]; settings: Settings }> {
  const [settings, supplies, products, productSupplies, kitItems, fixedCosts] = await Promise.all([
    loadSettings(db),
    loadSupplies(db),
    db.from("products").select("*").order("is_kit").order("name").then((r) => must<Product[]>(r, "produtos")),
    db.from("product_supplies").select("*").then((r) => must<ProductSupply[]>(r, "fichas técnicas")),
    db.from("kit_items").select("*").then((r) => must<KitItem[]>(r, "itens de kit")),
    loadFixedCosts(db),
  ]);
  return { settings, supplies, products, productSupplies, kitItems, fixedCosts };
}

export async function loadFeeTables(db: SupabaseClient): Promise<FeeTable[]> {
  const rows = must<(Omit<FeeTable, "tiers"> & { tiers: FeeTier[] })[]>(
    await db.from("fee_tables").select("*, tiers:fee_tiers(*)").order("marketplace").order("variant").order("version", { ascending: false }),
    "tabelas de taxas",
  );
  return rows.map((r) => ({ ...r, tiers: [...r.tiers].sort((a, b) => a.price_min - b.price_min) }));
}
