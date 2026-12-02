import "server-only";
import type { Marketplace } from "../types";
import { mlAuthorizeUrl, mlConfigured, mlExchangeCode } from "./mercadolivre";
import { shopeeAuthorizeUrl, shopeeConfigured, shopeeExchangeCode } from "./shopee";
import { tiktokAuthorizeUrl, tiktokConfigured, tiktokExchangeCode } from "./tiktok";

/** Ponto único para os fluxos OAuth de cada marketplace. */
export function isConfigured(m: Marketplace): boolean {
  if (m === "mercadolivre") return mlConfigured();
  if (m === "shopee") return shopeeConfigured();
  return tiktokConfigured();
}

export function authorizeUrl(m: Marketplace, state: string): string {
  if (m === "mercadolivre") return mlAuthorizeUrl(state);
  if (m === "shopee") return shopeeAuthorizeUrl(state);
  return tiktokAuthorizeUrl(state);
}

export async function exchangeCode(m: Marketplace, params: URLSearchParams, connectedBy: string) {
  const code = params.get("code");
  if (!code) throw new Error(params.get("error_description") ?? params.get("error") ?? "Autorização recusada.");
  if (m === "mercadolivre") return mlExchangeCode(code, connectedBy);
  if (m === "shopee") {
    const shopId = params.get("shop_id");
    if (!shopId) throw new Error("A Shopee não informou a loja (shop_id).");
    return shopeeExchangeCode(code, shopId, connectedBy);
  }
  return tiktokExchangeCode(code, connectedBy);
}
