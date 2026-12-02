"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { dbMessage, one, sql } from "@/lib/db";
import { attempt, bool, num, optStr, str, type ActionResult } from "@/lib/form";

const LISTING_TYPES = ["gold_special", "gold_pro"];

const PRODUCT_COLUMNS = [
  "name", "sku", "description", "original_art", "category_shopee", "category_tiktok", "ml_category_id",
  "weight_g", "pkg_length_cm", "pkg_width_cm", "pkg_height_cm", "stock", "min_stock", "production_minutes",
  "loss_pct", "ml_listing_type", "ml_logistic_type", "ml_shipping_mode", "ml_shipping_cost_manual", "active", "is_example",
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
  ];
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
    const row = await one<{ id: string }>(
      `insert into products (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
      values,
    ).catch((e) => {
      throw friendly(e);
    });
    newId = row!.id;
    revalidatePath("/", "layout");
  });
  if (res.ok && newId) redirect(`/produtos/${newId}#composicao`);
  return res;
}

export async function updateProduct(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const sets = PRODUCT_COLUMNS.map((c, i) => `${c} = $${i + 2}`).join(", ");
    await sql(`update products set ${sets} where id = $1`, [id, ...readProduct(f)]).catch((e) => {
      throw friendly(e);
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

const MAX_PHOTO = 3 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function uploadPhoto(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  await requireUser();
  return attempt(async () => {
    const file = f.get("photo");
    if (!(file instanceof File) || file.size === 0) throw new Error("Escolha uma imagem.");
    if (!TYPES.includes(file.type)) throw new Error("Use JPG, PNG ou WEBP.");
    if (file.size > MAX_PHOTO) throw new Error("Imagem maior que 3 MB.");
    const data = Buffer.from(await file.arrayBuffer()).toString("base64");
    await sql(
      `insert into product_photos (product_id, content_type, data_base64, updated_at) values ($1, $2, $3, now())
       on conflict (product_id) do update set content_type = excluded.content_type, data_base64 = excluded.data_base64, updated_at = now()`,
      [id, file.type, data],
    );
    await sql("update products set photo_url = $2 where id = $1", [id, `/api/fotos/${id}?v=${Date.now()}`]);
    revalidatePath("/", "layout");
    return "Foto atualizada.";
  });
}

export async function deleteProduct(id: string) {
  await requireUser();
  try {
    await sql("delete from products where id = $1", [id]);
  } catch (e) {
    throw friendly(e);
  }
  revalidatePath("/", "layout");
  redirect("/produtos");
}
