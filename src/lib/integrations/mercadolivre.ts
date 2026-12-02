import "server-only";
import type { NormalizedOrder } from "../orders/types";
import { fetchJson } from "./http";
import { mlOrderToNormalized, type MlOrder, type MlShipmentCosts } from "./mercadolivre-map";
import { callbackUrl, getTokens, saveTokens } from "./store";

/**
 * Mercado Livre — OAuth 2.0 do Mercado Livre Developers.
 * Documentação: https://developers.mercadolivre.com.br/pt_br/autenticacao-e-autorizacao
 */
const API = "https://api.mercadolibre.com";
const AUTH = "https://auth.mercadolivre.com.br/authorization";

function creds() {
  const id = process.env.ML_CLIENT_ID;
  const secret = process.env.ML_CLIENT_SECRET;
  if (!id || !secret) throw new Error("Configure ML_CLIENT_ID e ML_CLIENT_SECRET no servidor.");
  return { id, secret };
}

export function mlConfigured() {
  return Boolean(process.env.ML_CLIENT_ID && process.env.ML_CLIENT_SECRET);
}

export function mlAuthorizeUrl(state: string): string {
  const qs = new URLSearchParams({
    response_type: "code",
    client_id: creds().id,
    redirect_uri: callbackUrl("mercadolivre"),
    state,
  });
  return `${AUTH}?${qs}`;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  user_id: number;
}

async function tokenRequest(params: Record<string, string>): Promise<TokenResponse> {
  return fetchJson<TokenResponse>(
    `${API}/oauth/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams(params),
    },
    "Mercado Livre (token)",
  );
}

export async function mlExchangeCode(code: string, connectedBy: string) {
  const { id, secret } = creds();
  const t = await tokenRequest({
    grant_type: "authorization_code",
    client_id: id,
    client_secret: secret,
    code,
    redirect_uri: callbackUrl("mercadolivre"),
  });
  const me = await fetchJson<{ nickname?: string }>(`${API}/users/me`, { headers: { Authorization: `Bearer ${t.access_token}` } }, "Mercado Livre");
  await saveTokens("mercadolivre", {
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? null,
    accessExpiresAt: new Date(Date.now() + t.expires_in * 1000),
    refreshExpiresAt: null,
    accountId: String(t.user_id),
    accountName: me.nickname ?? null,
    connectedBy,
  });
}

/** Token válido (renova automaticamente quando faltam menos de 10 minutos). */
export async function mlAccess(): Promise<{ token: string; sellerId: string } | null> {
  const t = await getTokens("mercadolivre");
  if (!t || !t.accountId) return null;
  if (t.accessExpiresAt && t.accessExpiresAt.getTime() - Date.now() > 10 * 60_000) {
    return { token: t.accessToken, sellerId: t.accountId };
  }
  if (!t.refreshToken) return null;
  const { id, secret } = creds();
  // O refresh token do ML é de uso único: o novo substitui o antigo.
  const r = await tokenRequest({ grant_type: "refresh_token", client_id: id, client_secret: secret, refresh_token: t.refreshToken });
  await saveTokens("mercadolivre", {
    accessToken: r.access_token,
    refreshToken: r.refresh_token ?? t.refreshToken,
    accessExpiresAt: new Date(Date.now() + r.expires_in * 1000),
    refreshExpiresAt: null,
    accountId: String(r.user_id ?? t.accountId),
  });
  return { token: r.access_token, sellerId: String(r.user_id ?? t.accountId) };
}

async function get<T>(path: string, token: string): Promise<T> {
  return fetchJson<T>(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } }, "Mercado Livre");
}

/**
 * Pedidos desde uma data, com a tarifa de venda cobrada (order_items[].sale_fee)
 * e o frete pago pelo vendedor (GET /shipments/{id}/costs → senders[].cost).
 */
export async function mlFetchOrders(since: Date): Promise<NormalizedOrder[]> {
  const auth = await mlAccess();
  if (!auth) throw new Error("Mercado Livre não conectado.");
  const out: NormalizedOrder[] = [];
  const limit = 50;
  for (let offset = 0; offset < 2000; offset += limit) {
    const qs = new URLSearchParams({
      seller: auth.sellerId,
      "order.date_created.from": since.toISOString().replace("Z", "-00:00"),
      sort: "date_desc",
      limit: String(limit),
      offset: String(offset),
    });
    const page = await get<{ results: MlOrder[]; paging: { total: number } }>(`/orders/search?${qs}`, auth.token);
    for (const o of page.results) {
      let costs: MlShipmentCosts | null = null;
      let shipStatus: string | null = null;
      const shipId = o.shipping?.id;
      if (shipId) {
        costs = await get<MlShipmentCosts>(`/shipments/${shipId}/costs`, auth.token).catch(() => null);
        shipStatus = await get<{ status?: string }>(`/shipments/${shipId}`, auth.token)
          .then((s) => s.status ?? null)
          .catch(() => null);
      }
      out.push(mlOrderToNormalized(o, { sellerId: auth.sellerId, shipmentCosts: costs, shipmentStatus: shipStatus }));
    }
    if (offset + limit >= page.paging.total) break;
  }
  return out;
}
