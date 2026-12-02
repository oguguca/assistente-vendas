"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { attempt, bool, num, optStr, str, type ActionResult } from "@/lib/form";
import { requireMember } from "@/lib/supabase/server";

const LISTING_TYPES = ["gold_special", "gold_pro"];

function readProduct(f: FormData) {
  const name = str(f, "name");
  if (!name) throw new Error("Informe o nome do produto.");
  const sku = str(f, "sku").toUpperCase();
  if (!/^[A-Z0-9._-]{2,60}$/.test(sku)) throw new Error("SKU inválido: use letras, números, ponto, hífen ou sublinhado (2 a 60).");
  const listing = str(f, "ml_listing_type") || "gold_special";
  if (!LISTING_TYPES.includes(listing)) throw new Error("Tipo de anúncio do Mercado Livre inválido.");
  const mlCategory = optStr(f, "ml_category_id")?.toUpperCase() ?? null;
  if (mlCategory && !/^MLB\d+$/.test(mlCategory)) throw new Error("Categoria do Mercado Livre deve ser no formato MLB1234.");
  return {
    name,
    sku,
    description: optStr(f, "description"),
    original_art: bool(f, "original_art"),
    category_shopee: optStr(f, "category_shopee"),
    category_tiktok: optStr(f, "category_tiktok"),
    ml_category_id: mlCategory,
    weight_g: num(f, "weight_g", "Peso", { min: 0, fallback: 0 }),
    pkg_length_cm: num(f, "pkg_length_cm", "Comprimento", { min: 0, fallback: 0 }),
    pkg_width_cm: num(f, "pkg_width_cm", "Largura", { min: 0, fallback: 0 }),
    pkg_height_cm: num(f, "pkg_height_cm", "Altura", { min: 0, fallback: 0 }),
    stock: Math.trunc(num(f, "stock", "Estoque", { fallback: 0 })),
    min_stock: Math.trunc(num(f, "min_stock", "Estoque mínimo", { min: 0, fallback: 0 })),
    production_minutes: num(f, "production_minutes", "Tempo de produção", { min: 0, fallback: 0 }),
    loss_pct: num(f, "loss_pct", "% de perda", { min: 0, max: 99, fallback: 0 }),
    ml_listing_type: listing,
    ml_logistic_type: str(f, "ml_logistic_type") || "drop_off",
    ml_shipping_mode: str(f, "ml_shipping_mode") || "me2",
    ml_shipping_cost_manual: num(f, "ml_shipping_cost_manual", "Frete estimado", { min: 0, fallback: 0 }),
    active: bool(f, "active"),
    is_example: bool(f, "is_example"),
  };
}

function friendly(error: { code?: string; message: string }) {
  if (error.code === "23505") return "Já existe um produto com este SKU.";
  if (error.code === "23503") return "Este produto está em um kit ou em pedidos. Desative-o em vez de excluir.";
  return error.message;
}

export async function createProduct(_prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  let newId: string | null = null;
  const res = await attempt(async () => {
    const { supabase } = await requireMember();
    const data = { ...readProduct(f), is_kit: bool(f, "is_kit") };
    const { data: row, error } = await supabase.from("products").insert(data).select("id").single();
    if (error) throw new Error(friendly(error));
    newId = row.id;
    revalidatePath("/", "layout");
  });
  if (res.ok && newId) redirect(`/produtos/${newId}#composicao`);
  return res;
}

export async function updateProduct(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const { supabase } = await requireMember();
    const { error } = await supabase.from("products").update(readProduct(f)).eq("id", id);
    if (error) throw new Error(friendly(error));
    revalidatePath("/", "layout");
    return "Produto salvo.";
  });
}

const compositionSchema = z.object({
  supplies: z.array(z.object({ supply_id: z.string().uuid(), role: z.enum(["producao", "embalagem"]), qty: z.number().positive() })),
  kitItems: z.array(z.object({ product_id: z.string().uuid(), qty: z.number().int().positive() })),
});

export async function saveComposition(id: string, input: z.infer<typeof compositionSchema>): Promise<ActionResult> {
  return attempt(async () => {
    const parsed = compositionSchema.safeParse(input);
    if (!parsed.success) throw new Error("Quantidades inválidas na ficha técnica.");
    const { supabase } = await requireMember();
    const { error } = await supabase.rpc("save_product_composition", {
      p_product_id: id,
      p_supplies: parsed.data.supplies,
      p_kit_items: parsed.data.kitItems,
    });
    if (error) throw new Error(error.message);
    revalidatePath("/", "layout");
    return "Ficha técnica salva.";
  });
}

const MAX_PHOTO = 5 * 1024 * 1024;

export async function uploadPhoto(id: string, _prev: ActionResult | null, f: FormData): Promise<ActionResult> {
  return attempt(async () => {
    const file = f.get("photo");
    if (!(file instanceof File) || file.size === 0) throw new Error("Escolha uma imagem.");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Use JPG, PNG ou WEBP.");
    if (file.size > MAX_PHOTO) throw new Error("Imagem maior que 5 MB.");
    const { supabase } = await requireMember();
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${id}/${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("product-photos").upload(path, file, { contentType: file.type });
    if (error) throw new Error(`Falha no envio da foto: ${error.message}`);
    const { data } = supabase.storage.from("product-photos").getPublicUrl(path);
    const { error: e2 } = await supabase.from("products").update({ photo_url: data.publicUrl }).eq("id", id);
    if (e2) throw new Error(e2.message);
    revalidatePath("/", "layout");
    return "Foto atualizada.";
  });
}

export async function deleteProduct(id: string) {
  const { supabase } = await requireMember();
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) throw new Error(friendly(error));
  revalidatePath("/", "layout");
  redirect("/produtos");
}
