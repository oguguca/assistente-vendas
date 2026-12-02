import "server-only";
import type { NormalizedOrder } from "../orders/types";
import { fetchJson, sleep } from "./http";
import { shopeeOrderToNormalized, shopeeSign, type ShopeeEscrow, type ShopeeOrderDetail } from "./shopee-map";
import { callbackUrl, getTokens, saveTokens } from "./store";

/**
 * Shopee Open Platform (API v2).
 * Documentação: https://open.shopee.com/documents/v2/v2.auth.get_token_by_resend_code
 */
function cfg() {
  const partnerId = process.env.SHOPEE_PARTNER_ID;
  const partnerKey = process.env.SHOPEE_PARTNER_KEY;
  if (!partnerId || !partnerKey) throw new Error("Configure SHOPEE_PARTNER_ID e SHOPEE_PARTNER_KEY no servidor.");
  const host = (process.env.SHOPEE_API_HOST || "https://partner.shopeemobile.com").replace(/\/$/, "");
  return { partnerId, partnerKey, host };
}

export function shopeeConfigured() {
  return Boolean(process.env.SHOPEE_PARTNER_ID && process.env.SHOPEE_PARTNER_KEY);
}

const now = () => Math.floor(Date.now() / 1000);

function publicUrl(path: string, extra: Record<string, string> = {}): string {
  const { partnerId, partnerKey, host } = cfg();
  const timestamp = now();
  const sign = shopeeSign(partnerKey, { partnerId, path, timestamp });
  return `${host}${path}?${new URLSearchParams({ partner_id: partnerId, timestamp: String(timestamp), sign, ...extra })}`;
}

export function shopeeAuthorizeUrl(state: string): string {
  // A Shopee devolve ?code=&shop_id= no redirect; o state vai junto na URL de retorno.
  return publicUrl("/api/v2/shop/auth_partner", { redirect: `${callbackUrl("shopee")}?state=${encodeURIComponent(state)}` });
}

interface TokenResp {
  access_token: string;
  refresh_token: string;
  expire_in: number;
  error?: string;
  message?: string;
}

async function tokenCall(path: string, body: Record<string, unknown>): Promise<TokenResp> {
  const r = await fetchJson<TokenResp>(publicUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }, "Shopee (token)");
  if (r.error) throw new Error(`Shopee: ${r.message || r.error}`);
  return r;
}

export async function shopeeExchangeCode(code: string, shopId: string, connectedBy: string) {
  const { partnerId } = cfg();
  const t = await tokenCall("/api/v2/auth/token/get", { code, shop_id: Number(shopId), partner_id: Number(partnerId) });
  await saveTokens("shopee", {
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    accessExpiresAt: new Date(Date.now() + t.expire_in * 1000),
    refreshExpiresAt: new Date(Date.now() + 30 * 86_400_000),
    accountId: shopId,
    accountName: `Loja ${shopId}`,
    connectedBy,
  });
}

async function access(): Promise<{ token: string; shopId: string }> {
  const t = await getTokens("shopee");
  if (!t || !t.accountId) throw new Error("Shopee não conectada.");
  if (t.accessExpiresAt && t.accessExpiresAt.getTime() - Date.now() > 10 * 60_000) return { token: t.accessToken, shopId: t.accountId };
  if (!t.refreshToken) throw new Error("Shopee: reconecte a loja.");
  const { partnerId } = cfg();
  const r = await tokenCall("/api/v2/auth/access_token/get", {
    refresh_token: t.refreshToken,
    shop_id: Number(t.accountId),
    partner_id: Number(partnerId),
  });
  await saveTokens("shopee", {
    accessToken: r.access_token,
    refreshToken: r.refresh_token,
    accessExpiresAt: new Date(Date.now() + r.expire_in * 1000),
    refreshExpiresAt: new Date(Date.now() + 30 * 86_400_000),
  });
  return { token: r.access_token, shopId: t.accountId };
}

async function shopGet<T>(path: string, params: Record<string, string>, auth: { token: string; shopId: string }): Promise<T> {
  const { partnerId, partnerKey, host } = cfg();
  const timestamp = now();
  const sign = shopeeSign(partnerKey, { partnerId, path, timestamp, accessToken: auth.token, shopId: auth.shopId });
  const qs = new URLSearchParams({
    partner_id: partnerId,
    timestamp: String(timestamp),
    access_token: auth.token,
    shop_id: auth.shopId,
    sign,
    ...params,
  });
  const r = await fetchJson<{ error?: string; message?: string; response?: T }>(`${host}${path}?${qs}`, {}, "Shopee");
  if (r.error) throw new Error(`Shopee ${path}: ${r.message || r.error}`);
  return r.response as T;
}

/** Pedidos (janelas de 15 dias, limite da API) com o detalhamento financeiro (get_escrow_detail). */
export async function shopeeFetchOrders(since: Date): Promise<NormalizedOrder[]> {
  const auth = await access();
  const sns: string[] = [];
  const end = now();
  for (let from = Math.floor(since.getTime() / 1000); from < end; from += 15 * 86_400) {
    const to = Math.min(end, from + 15 * 86_400 - 1);
    let cursor = "";
    for (let page = 0; page < 50; page++) {
      const r = await shopGet<{ order_list: { order_sn: string }[]; more: boolean; next_cursor: string }>(
        "/api/v2/order/get_order_list",
        { time_range_field: "create_time", time_from: String(from), time_to: String(to), page_size: "100", cursor },
        auth,
      );
      sns.push(...r.order_list.map((o) => o.order_sn));
      if (!r.more) break;
      cursor = r.next_cursor;
    }
  }

  const out: NormalizedOrder[] = [];
  for (let i = 0; i < sns.length; i += 50) {
    const batch = sns.slice(i, i + 50);
    const detail = await shopGet<{ order_list: ShopeeOrderDetail[] }>(
      "/api/v2/order/get_order_detail",
      { order_sn_list: batch.join(","), response_optional_fields: "item_list,buyer_username" },
      auth,
    );
    for (const o of detail.order_list) {
      if (o.order_status === "UNPAID") continue;
      const escrow = await shopGet<ShopeeEscrow>("/api/v2/payment/get_escrow_detail", { order_sn: o.order_sn }, auth).catch(() => null);
      out.push(shopeeOrderToNormalized(o, escrow));
      await sleep(100);
    }
  }
  return out;
}
