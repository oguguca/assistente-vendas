"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireUser } from "@/lib/auth";
import { disconnect } from "@/lib/integrations/store";
import { syncMarketplace, type SyncResult } from "@/lib/integrations/sync";
import { MARKETPLACES, type Marketplace } from "@/lib/types";

export async function syncNow(m: Marketplace): Promise<SyncResult> {
  const user = await requireUser();
  if (!MARKETPLACES.includes(m)) return { marketplace: m, ok: false, message: "Marketplace inválido" };
  const res = await syncMarketplace(m, user.id);
  revalidatePath("/", "layout");
  return res;
}

export async function disconnectIntegration(m: Marketplace) {
  await requireAdmin();
  if (!MARKETPLACES.includes(m)) return;
  await disconnect(m);
  revalidatePath("/integracoes");
}
