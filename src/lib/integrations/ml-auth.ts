import "server-only";
import { mlAccess } from "./mercadolivre";

export interface MlAuth {
  token: string;
  sellerId: string;
}

/**
 * Token OAuth do Mercado Livre para consultas de preço/frete.
 * Retorna null enquanto a integração não estiver conectada.
 */
export async function getMlAuth(): Promise<MlAuth | null> {
  return mlAccess();
}
