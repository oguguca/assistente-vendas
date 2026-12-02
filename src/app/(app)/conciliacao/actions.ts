"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { reconcileOrders } from "@/lib/reconcile/service";

export async function markReviewed(orderId: string) {
  await requireUser();
  await sql("update orders set fee_reviewed = true where id = $1", [orderId]);
  revalidatePath("/", "layout");
}

export async function recalculateAll(): Promise<string> {
  await requireUser();
  const flagged = await reconcileOrders();
  revalidatePath("/", "layout");
  return `Conciliação refeita para os pedidos dos últimos 120 dias: ${flagged} com taxa divergente.`;
}
