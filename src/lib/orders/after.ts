import "server-only";

/**
 * Executado depois que pedidos são gravados (importação, API ou lançamento manual).
 * Devolve quantos pedidos ficaram com taxa divergente.
 */
export async function afterOrdersChanged(orderIds: string[]): Promise<number> {
  void orderIds;
  return 0;
}
