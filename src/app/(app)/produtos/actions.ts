"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { dbMessage, sql, tx } from "@/lib/db";
import { attempt, bool, num, optStr, str, type ActionResult } from "@/lib/form";
import { readPhoto, saveProductPhoto } from "@/lib/photos";
import { MARKETPLACES, type Marketplace } from "@/lib/types";
import { parseQuantities, parseSizes } from "@/lib/variants";

const LISTING_TYPES = ["gold_special", "gold_pro"];

const PRODUCT_COLUMNS = [
  "name", "sku", "description", "original_art", "category_shopee", "category_tiktok", "ml_category_id",
  "weight_g", "pkg_length_cm", "pkg_width_cm", "pkg_height_cm", "stock", "min_stock", "production_minutes",
  "loss_pct", "ml_listing_type", "ml_logistic_type", "ml_shipping_mode", "ml_shipping_cost_manual", "active", "is_example",
  "marketplaces", "is_custom", "cost_basis", "sheet_width_cm", "sheet_height_cm", "sheet_gap_mm", "setup_minutes",
] as const;

function readProduct(f: FormData): unknown[] {
  const name = str(f, "name");
  if (!name) throw new Error("Informe o nome do produto.");
  const sku = str(f, "sku").toUpperCase();
  if (!/^[A-Z0-9._-]{2,60}$/.test(sku)) throw new Error("SKU inválido: use letras, números, ponto, hífen ou sublinhado (2 a 60).");
  const listing = str(f, "ml_listing_type") || "gold_special";
  if (!LISTING_TYPES.includes(listing)) throw new Error("Tipo de anúncio do Mercado Livre inválido.");
  const mlCategory = optStr(f, "ml_category_id")?.toUpperCase() ?? null;
  if (mlCategory && !/^MLB\d+$/.test(mlCategory)) throw new Error("Categoria do Mercado Livre deve ser no formato MLB1234.");
  // mesma ordem de PRODUCT_COLUMNS
  return [
    name,
    sku,
    optStr(f, "description"),
    bool(f, "original_art"),
    optStr(f, "category_shopee"),
    optStr(f, "category_tiktok"),
    mlCategory,
    num(f, "weight_g", "Peso", { min: 0, fallback: 0 }),
    num(f, "pkg_length_cm", "Comprimento", { min: 0, fallback: 0 }),
    num(f, "pkg_width_cm", "Largura", { min: 0, fallback: 0 }),
    num(f, "pkg_height_cm", "Altura", { min: 0, fallback: 0 }),
    Math.trunc(num(f, "stock", "Estoque", { fallback: 0 })),
    Math.trunc(num(f, "min_stock", "Estoque mínimo", { min: 0, fallback: 0 })),
    num(f, "production_minutes", "Tempo de produção", { min: 0, fallback: 0 }),
    num(f, "loss_pct", "% de perda", { min: 0, max: 99, fallback: 0 }),
    listing,
    str(f, "ml_logistic_type") || "drop_off",
    str(f, "ml_shipping_mode") || "me2",
    num(f, "ml_shipping_cost_manual", "Frete estimado", { min: 0, fallback: 0 }),
    bool(f, "active"),
    bool(f, "is_example"),
    readMarketplaces(f),
    str(f, "is_custom") === "1",
    str(f, "cost_basis") === "folha" ? "folha" : "unidade",
    num(f, "sheet_width_cm", "Largura da folha", { min: 1, fallback: 19 }),
    num(f, "sheet_height_cm", "Altura da folha", { min: 1, fallback: 27 }),
    num(f, "sheet_gap_mm", "Espaço entre adesivos", { min: 0, fallback: 3 }),
    num(f, "setup_minutes", "Preparo por pedido", { min: 0, fallback: 0 }),
  ];
}

function readMarketplaces(f: FormData): Marketplace[] {
  const list = f.getAll("marketplaces").map(String).filter((m): m is Marketplace => MARKETPLACES.includes(m as Marketplace));
  if (list.length === 0) throw new Error("Marque pelo menos um marketplace onde vai vender.");
  return [...new Set(list)];
}

function readVariations(f: FormData) {
  return { qtys: parseQuantities(str(f, "var_quantities")), sizes: parseSizes(str(f, "var_sizes")) };
}

async function saveVariations(
  c: { query: (text: string, params?: unknown[]) => Promise<unknown> },
  productId: string,
  v: { qtys: number[]; sizes: { w: number; h: number }[] },
) {
  await c.query("delete from product_variation_values where product_id = $1", [productId]);
  for (const [i, q] of v.qtys.entries()) {
    await c.query("insert into product_variation_values (product_id, axis, qty, position) values ($1, 'quantidade', $2, $3)", [productId, q, i]);
  }
  for (const [i, s] of v.sizes.entries()) {
    await c.query(
      "insert into product_variation_values (product_id, axis, width_cm, height_cm, position) values ($1, 'tamanho', $2, $3, $4)",
      [productId, s.w, s.h, i],
    );
  }
}

function friendly(e: unknown): Error {
  const code = (e as { code?: string }).code;
  if (code === "23505") return new Error("Já existe um produto com este SKU.");
  if (code === "23503") return new Error("Este produto está em um kit. Desative-o em vez de excluir.");
  return new Error(dbMessage(e));
}

export async function createProduct(_prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  let newId: string | null = null;
  const res = await attempt(async () => {
    const values = [...readProduct(f), bool(f, "is_kit")];
    const cols = [...PRODUCT_COLUMNS, "is_kit"];
    const variations = readVariations(f);
    const photo = await readPhoto(f);
    const id = await tx(async (c) => {
      const { rows } = await c
        .query<{ id: string }>(
          `insert into products (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
          values,
        )
        .catch((e) => {
          throw friendly(e);
        });
      await saveVariations(c, rows[0].id, variations);
      return rows[0].id;
    });
    if (photo) await saveProductPhoto(id, photo);
    newId = id;
    revalidatePath("/", "layout");
  });
  if (res.ok && newId) redirect(`/produtos/${newId}#composicao`);
  return res;
}

export async function updateProduct(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const sets = PRODUCT_COLUMNS.map((c, i) => `${c} = $${i + 2}`).join(", ");
    const values = readProduct(f);
    const variations = readVariations(f);
    await tx(async (c) => {
      await c.query(`update products set ${sets} where id = $1`, [id, ...values]).catch((e) => {
        throw friendly(e);
      });
      await saveVariations(c, id, variations);
    });
    revalidatePath("/", "layout");
    return "Produto salvo.";
  });
}

const compositionSchema = z.object({
  supplies: z.array(z.object({ supply_id: z.string().uuid(), role: z.enum(["producao", "embalagem"]), qty: z.number().positive() })),
  kitItems: z.array(z.object({ product_id: z.string().uuid(), qty: z.number().int().positive() })),
});

export async function saveComposition(id: string, input: z.infer<typeof compositionSchema>): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const parsed = compositionSchema.safeParse(input);
    if (!parsed.success) throw new Error("Quantidades inválidas na ficha técnica.");
    await sql("select save_product_composition($1, $2, $3)", [
      id,
      JSON.stringify(parsed.data.supplies),
      JSON.stringify(parsed.data.kitItems),
    ]);
    revalidatePath("/", "layout");
    return "Ficha técnica salva.";
  });
}

export async function uploadPhoto(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const photo = await readPhoto(f);
    if (!photo) throw new Error("Escolha ou cole uma imagem.");
    await saveProductPhoto(id, photo);
    revalidatePath("/", "layout");
    return "Foto atualizada.";
  });
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  await requireUser();
  try {
    const kits = await sql<{ name: string }>(
      "select p.name from kit_items k join products p on p.id = k.kit_id where k.product_id = $1 order by p.name",
      [id],
    );
    if (kits.length) {
      return { ok: false, error: `Este produto faz parte do kit: ${kits.map((k) => k.name).join(", ")}. Tire do kit primeiro ou desative o produto.` };
    }
    await sql("delete from products where id = $1", [id]);
  } catch (e) {
    return { ok: false, error: friendly(e).message };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Cria uma cópia (com a ficha técnica) para cadastrar um produto parecido rápido. */
export async function duplicateProduct(id: string) {
  await requireUser();
  const newId = await tx(async (c) => {
    const { rows } = await c.query<{ sku: string; name: string }>("select sku, name from products where id = $1", [id]);
    if (!rows[0]) throw new Error("Produto não encontrado.");
    let sku = `${rows[0].sku}-COPIA`.slice(0, 55);
    for (let n = 2; (await c.query("select 1 from products where sku = $1", [sku])).rows.length; n++) {
      sku = `${rows[0].sku}-COPIA${n}`.slice(0, 60);
    }
    const cols = PRODUCT_COLUMNS.filter((col) => col !== "name" && col !== "sku" && col !== "stock" && col !== "is_example");
    const { rows: ins } = await c.query<{ id: string }>(
      `insert into products (name, sku, stock, is_example, is_kit, photo_url, ${cols.join(", ")})
       select $2, $3, 0, false, is_kit, null, ${cols.join(", ")} from products where id = $1 returning id`,
      [id, `${rows[0].name} (cópia)`, sku],
    );
    const nid = ins[0].id;
    await c.query("insert into product_supplies (product_id, supply_id, role, qty) select $2, supply_id, role, qty from product_supplies where product_id = $1", [id, nid]);
    await c.query("insert into kit_items (kit_id, product_id, qty) select $2, product_id, qty from kit_items where kit_id = $1", [id, nid]);
    await c.query(
      `insert into product_variation_values (product_id, axis, qty, width_cm, height_cm, position)
       select $2, axis, qty, width_cm, height_cm, position from product_variation_values where product_id = $1`,
      [id, nid],
    );
    return nid;
  });
  revalidatePath("/", "layout");
  redirect(`/produtos/${newId}?copia=1`);
}
