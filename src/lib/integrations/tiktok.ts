import "server-only";
import type { NormalizedOrder } from "../orders/types";
import { fetchJson, sleep } from "./http";
import { getTokens, saveTokens } from "./store";
import { tiktokOrderToNormalized, tiktokSign, type TiktokOrder, type TiktokStatement } from "./tiktok-map";

/**
 * TikTok Shop Partner Center — Open API (versões 202309).
 * Documentação: https://partner.tiktokshop.com/docv2
 */
const AUTH_HOST = "https://auth.tiktok-shops.com";
const API_HOST = "https://open-api.tiktokglobalshop.com";

function cfg() {
  const appKey = process.env.TIKTOK_APP_KEY;
  const appSecret = process.env.TIKTOK_APP_SECRET;
  const serviceId = process.env.TIKTOK_SERVICE_ID;
  if (!appKey || !appSecret || !serviceId) throw new Error("Configure TIKTOK_APP_KEY, TIKTOK_APP_SECRET e TIKTOK_SERVICE_ID no servidor.");
  return { appKey, appSecret, serviceId };
}

export function tiktokConfigured() {
  return Boolean(process.env.TIKTOK_APP_KEY && process.env.TIKTOK_APP_SECRET && process.env.TIKTOK_SERVICE_ID);
}

export function tiktokAuthorizeUrl(state: string): string {
  // A URL de retorno é a cadastrada no app (Partner Center): {APP_URL}/api/integracoes/callback/tiktok
  return `https://services.tiktokshop.com/open/authorize?${new URLSearchParams({ service_id: cfg().serviceId, state })}`;
}

interface TokenData {
  access_token: string;
  access_token_expire_in: number;
  refresh_token: string;
  refresh_token_expire_in: number;
  seller_name?: string;
  open_id?: string;
}

async function tokenCall(path: string, params: Record<string, string>): Promise<TokenData> {
  const { appKey, appSecret } = cfg();
  const qs = new URLSearchParams({ app_key: appKey, app_secret: appSecret, ...params });
  const r = await fetchJson<{ code: number; message: string; data: TokenData }>(`${AUTH_HOST}${path}?${qs}`, {}, "TikTok (token)");
  if (r.code !== 0) throw new Error(`TikTok: ${r.message}`);
  return r.data;
}

async function call<T>(method: "GET" | "POST", path: string, token: string, params: Record<string, string> = {}, body?: unknown): Promise<T> {
  const { appKey, appSecret } = cfg();
  const all = { app_key: appKey, timestamp: String(Math.floor(Date.now() / 1000)), ...params };
  const bodyText = body === undefined ? "" : JSON.stringify(body);
  const sign = tiktokSign(appSecret, path, all, bodyText);
  const r = await fetchJson<{ code: number; message: string; data: T }>(
    `${API_HOST}${path}?${new URLSearchParams({ ...all, sign })}`,
    {
      method,
      headers: { "x-tts-access-token": token, "Content-Type": "application/json" },
      body: body === undefined ? undefined : bodyText,
    },
    "TikTok Shop",
  );
  if (r.code !== 0) throw new Error(`TikTok ${path}: ${r.message}`);
  return r.data;
}

async function saveAndShop(t: TokenData, connectedBy?: string) {
  const shops = await call<{ shops: { cipher: string; id: string; name: string }[] }>("GET", "/authorization/202309/shops", t.access_token);
  const shop = shops.shops?.[0];
  await saveTokens("tiktok", {
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    accessExpiresAt: new Date(t.access_token_expire_in * 1000),
    refreshExpiresAt: new Date(t.refresh_token_expire_in * 1000),
    accountId: shop?.id ?? t.open_id ?? null,
    accountName: shop?.name ?? t.seller_name ?? null,
    extra: shop ? { shop_cipher: shop.cipher } : {},
    connectedBy,
  });
}

export async function tiktokExchangeCode(code: string, connectedBy: string) {
  const t = await tokenCall("/api/v2/token/get", { auth_code: code, grant_type: "authorized_code" });
  await saveAndShop(t, connectedBy);
}

async function access(): Promise<{ token: string; cipher: string }> {
  const t = await getTokens("tiktok");
  if (!t) throw new Error("TikTok Shop não conectado.");
  let token = t.accessToken;
  if (!t.accessExpiresAt || t.accessExpiresAt.getTime() - Date.now() < 30 * 60_000) {
    if (!t.refreshToken) throw new Error("TikTok Shop: reconecte a loja.");
    const r = await tokenCall("/api/v2/token/refresh", { refresh_token: t.refreshToken, grant_type: "refresh_token" });
    await saveAndShop(r);
    token = r.access_token;
  }
  const fresh = await getTokens("tiktok");
  const cipher = String(fresh?.extra.shop_cipher ?? t.extra.shop_cipher ?? "");
  if (!cipher) throw new Error("TikTok Shop: loja não encontrada na autorização.");
  return { token, cipher };
}

/** Pedidos e as taxas reais do extrato financeiro de cada pedido. */
export async function tiktokFetchOrders(since: Date): Promise<NormalizedOrder[]> {
  const { token, cipher } = await access();
  const out: NormalizedOrder[] = [];
  let pageToken = "";
  for (let page = 0; page < 100; page++) {
    const params: Record<string, string> = { shop_cipher: cipher, page_size: "50", sort_field: "create_time", sort_order: "DESC" };
    if (pageToken) params.page_token = pageToken;
    const data = await call<{ orders?: TiktokOrder[]; next_page_token?: string }>("POST", "/order/202309/orders/search", token, params, {
      create_time_ge: Math.floor(since.getTime() / 1000),
    });
    for (const o of data.orders ?? []) {
      if (o.status === "UNPAID") continue;
      const st = await call<TiktokStatement>("GET", `/finance/202309/orders/${o.id}/statement_transactions`, token, { shop_cipher: cipher }).catch(
        () => null,
      );
      out.push(tiktokOrderToNormalized(o, st));
      await sleep(100);
    }
    if (!data.next_page_token) break;
    pageToken = data.next_page_token;
  }
  return out;
}
