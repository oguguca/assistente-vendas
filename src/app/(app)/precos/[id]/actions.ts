"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { parseDecimal } from "@/lib/format";
import { MARKETPLACES } from "@/lib/types";

export async function saveListedPrices(productId: string, form: FormData) {
  await requireUser();
  for (const m of MARKETPLACES) {
    const price = parseDecimal(String(form.get(m) ?? ""));
    await sql(
      `insert into product_listings (product_id, marketplace, listed_price) values ($1, $2, $3)
       on conflict (product_id, marketplace) do update set listed_price = excluded.listed_price`,
      [productId, m, price && price > 0 ? price : null],
    );
  }
  revalidatePath(`/precos/${productId}`);
  revalidatePath("/precos");
}
