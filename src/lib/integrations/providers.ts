import "server-only";
import type { Marketplace } from "../types";
import { mlAuthorizeUrl, mlConfigured, mlExchangeCode } from "./mercadolivre";

/** Ponto único para os fluxos OAuth de cada marketplace. */
export function isConfigured(m: Marketplace): boolean {
  if (m === "mercadolivre") return mlConfigured();
  return false;
}

export function authorizeUrl(m: Marketplace, state: string): string {
  if (m === "mercadolivre") return mlAuthorizeUrl(state);
  throw new Error("Integração ainda não disponível.");
}

export async function exchangeCode(m: Marketplace, params: URLSearchParams, connectedBy: string) {
  const code = params.get("code");
  if (!code) throw new Error(params.get("error_description") ?? params.get("error") ?? "Autorização recusada.");
  if (m === "mercadolivre") return mlExchangeCode(code, connectedBy);
  throw new Error("Integração ainda não disponível.");
}
