import "server-only";
import { sql } from "./db";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 3 * 1024 * 1024;

/** Lê a foto enviada no campo "photo" (ou null se nenhuma foi escolhida). */
export async function readPhoto(f: FormData): Promise<{ type: string; base64: string } | null> {
  const file = f.get("photo");
  if (!(file instanceof File) || file.size === 0) return null;
  if (!TYPES.includes(file.type)) throw new Error("A foto precisa ser JPG, PNG ou WEBP.");
  if (file.size > MAX) throw new Error("Foto maior que 3 MB.");
  return { type: file.type, base64: Buffer.from(await file.arrayBuffer()).toString("base64") };
}

export async function saveProductPhoto(productId: string, photo: { type: string; base64: string }) {
  await sql(
    `insert into product_photos (product_id, content_type, data_base64, updated_at) values ($1, $2, $3, now())
     on conflict (product_id) do update set content_type = excluded.content_type, data_base64 = excluded.data_base64, updated_at = now()`,
    [productId, photo.type, photo.base64],
  );
  await sql("update products set photo_url = $2 where id = $1", [productId, `/api/fotos/${productId}?v=${Date.now()}`]);
}

export async function saveSupplyPhoto(supplyId: string, photo: { type: string; base64: string }) {
  await sql(
    `insert into supply_photos (supply_id, content_type, data_base64, updated_at) values ($1, $2, $3, now())
     on conflict (supply_id) do update set content_type = excluded.content_type, data_base64 = excluded.data_base64, updated_at = now()`,
    [supplyId, photo.type, photo.base64],
  );
  await sql("update supplies set photo_url = $2 where id = $1", [supplyId, `/api/fotos/insumo/${supplyId}?v=${Date.now()}`]);
}
