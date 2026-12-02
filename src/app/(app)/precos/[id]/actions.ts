"use server";

import { revalidatePath } from "next/cache";
import { parseDecimal } from "@/lib/format";
import { requireMember } from "@/lib/supabase/server";
import { MARKETPLACES } from "@/lib/types";

export async function saveListedPrices(productId: string, form: FormData) {
  const { supabase } = await requireMember();
  for (const m of MARKETPLACES) {
    const price = parseDecimal(String(form.get(m) ?? ""));
    const { error } = await supabase
      .from("product_listings")
      .upsert({ product_id: productId, marketplace: m, listed_price: price && price > 0 ? price : null }, { onConflict: "product_id,marketplace" });
    if (error) throw new Error(error.message);
  }
  revalidatePath(`/precos/${productId}`);
  revalidatePath("/precos");
}
