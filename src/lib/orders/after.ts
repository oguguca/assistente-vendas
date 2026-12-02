import "server-only";
import { reconcileOrders } from "../reconcile/service";

/**
 * Executado depois que pedidos são gravados (importação, API ou lançamento manual):
 * roda a conciliação e devolve quantos ficaram com taxa divergente.
 */
export async function afterOrdersChanged(orderIds: string[]): Promise<number> {
  return reconcileOrders(orderIds);
}
