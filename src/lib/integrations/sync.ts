import "server-only";
import { afterOrdersChanged } from "../orders/after";
import type { NormalizedOrder } from "../orders/types";
import { upsertOrders } from "../orders/upsert";
import type { Marketplace } from "../types";
import { mlFetchOrders } from "./mercadolivre";
import { shopeeFetchOrders } from "./shopee";
import { tiktokFetchOrders } from "./tiktok";
import { getIntegration, setIntegrationError, setSyncResult } from "./store";

type Fetcher = (since: Date) => Promise<NormalizedOrder[]>;

const FETCHERS: Record<Marketplace, Fetcher> = {
  mercadolivre: mlFetchOrders,
  shopee: shopeeFetchOrders,
  tiktok: tiktokFetchOrders,
};

export interface SyncResult {
  marketplace: Marketplace;
  ok: boolean;
  message: string;
}

/** Busca pedidos desde a última sincronização (com 3 dias de folga) ou dos últimos 30 dias. */
export async function syncMarketplace(m: Marketplace, actor: string): Promise<SyncResult> {
  const fetcher = FETCHERS[m];
  if (!fetcher) return { marketplace: m, ok: false, message: "Integração não disponível." };
  const integ = await getIntegration(m);
  if (!integ || integ.status === "desconectado") return { marketplace: m, ok: false, message: "Não conectado." };

  const since = integ.last_sync_at
    ? new Date(new Date(integ.last_sync_at).getTime() - 3 * 86_400_000)
    : new Date(Date.now() - 30 * 86_400_000);
  try {
    const orders = await fetcher(since);
    const summary = await upsertOrders(orders, "api", actor);
    const flagged = await afterOrdersChanged(summary.orderIds);
    const message =
      `${summary.created} novo(s), ${summary.updated} atualizado(s)` +
      (flagged ? `, ${flagged} com taxa divergente` : "") +
      (summary.unmatchedSkus.length ? `. Sem produto vinculado: ${summary.unmatchedSkus.slice(0, 10).join(", ")}` : "");
    await setSyncResult(m, message);
    return { marketplace: m, ok: true, message };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Erro na sincronização";
    await setIntegrationError(m, message);
    return { marketplace: m, ok: false, message };
  }
}

export async function syncAll(actor: string): Promise<SyncResult[]> {
  const results: SyncResult[] = [];
  for (const m of Object.keys(FETCHERS) as Marketplace[]) results.push(await syncMarketplace(m, actor));
  return results;
}
