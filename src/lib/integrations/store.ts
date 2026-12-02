import "server-only";
import { randomBytes } from "node:crypto";
import { decrypt, encrypt } from "../crypto";
import { one, sql } from "../db";
import type { Marketplace } from "../types";

export interface Integration {
  marketplace: Marketplace;
  status: "desconectado" | "conectado" | "erro";
  account_id: string | null;
  account_name: string | null;
  access_expires_at: string | null;
  refresh_expires_at: string | null;
  extra: Record<string, unknown>;
  last_sync_at: string | null;
  last_sync_summary: string | null;
  last_error: string | null;
  connected_by: string | null;
  updated_at: string;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
  accessExpiresAt: Date | null;
  refreshExpiresAt: Date | null;
}

const PUBLIC_COLS =
  "marketplace, status, account_id, account_name, access_expires_at, refresh_expires_at, extra, last_sync_at, last_sync_summary, last_error, connected_by, updated_at";

export async function listIntegrations(): Promise<Integration[]> {
  return sql<Integration & Record<string, unknown>>(`select ${PUBLIC_COLS} from integrations`);
}

export async function getIntegration(m: Marketplace): Promise<Integration | null> {
  return one<Integration & Record<string, unknown>>(`select ${PUBLIC_COLS} from integrations where marketplace = $1`, [m]);
}

export async function getTokens(m: Marketplace): Promise<(Tokens & { accountId: string | null; extra: Record<string, unknown> }) | null> {
  const row = await one<{
    access_token_enc: string | null;
    refresh_token_enc: string | null;
    access_expires_at: string | null;
    refresh_expires_at: string | null;
    account_id: string | null;
    extra: Record<string, unknown>;
  }>(
    "select access_token_enc, refresh_token_enc, access_expires_at, refresh_expires_at, account_id, extra from integrations where marketplace = $1 and status <> 'desconectado'",
    [m],
  );
  if (!row?.access_token_enc) return null;
  return {
    accessToken: decrypt(row.access_token_enc),
    refreshToken: row.refresh_token_enc ? decrypt(row.refresh_token_enc) : null,
    accessExpiresAt: row.access_expires_at ? new Date(row.access_expires_at) : null,
    refreshExpiresAt: row.refresh_expires_at ? new Date(row.refresh_expires_at) : null,
    accountId: row.account_id,
    extra: row.extra ?? {},
  };
}

export async function saveTokens(
  m: Marketplace,
  t: Tokens & { accountId?: string | null; accountName?: string | null; extra?: Record<string, unknown>; connectedBy?: string },
) {
  await sql(
    `insert into integrations (marketplace, status, account_id, account_name, access_token_enc, refresh_token_enc,
                               access_expires_at, refresh_expires_at, extra, connected_by, last_error)
     values ($1, 'conectado', $2, $3, $4, $5, $6, $7, coalesce($8::jsonb, '{}'::jsonb), $9, null)
     on conflict (marketplace) do update set
       status = 'conectado',
       account_id = coalesce(excluded.account_id, integrations.account_id),
       account_name = coalesce(excluded.account_name, integrations.account_name),
       access_token_enc = excluded.access_token_enc,
       refresh_token_enc = coalesce(excluded.refresh_token_enc, integrations.refresh_token_enc),
       access_expires_at = excluded.access_expires_at,
       refresh_expires_at = coalesce(excluded.refresh_expires_at, integrations.refresh_expires_at),
       extra = integrations.extra || coalesce($8::jsonb, '{}'::jsonb),
       connected_by = coalesce(excluded.connected_by, integrations.connected_by),
       last_error = null`,
    [
      m,
      t.accountId ?? null,
      t.accountName ?? null,
      encrypt(t.accessToken),
      t.refreshToken ? encrypt(t.refreshToken) : null,
      t.accessExpiresAt,
      t.refreshExpiresAt,
      t.extra ? JSON.stringify(t.extra) : null,
      t.connectedBy ?? null,
    ],
  );
}

export async function setIntegrationError(m: Marketplace, message: string) {
  await sql(
    `insert into integrations (marketplace, status, last_error) values ($1, 'erro', $2)
     on conflict (marketplace) do update set status = case when integrations.access_token_enc is null then 'erro' else integrations.status end,
                                             last_error = excluded.last_error`,
    [m, message.slice(0, 500)],
  );
}

export async function setSyncResult(m: Marketplace, summary: string) {
  await sql("update integrations set last_sync_at = now(), last_sync_summary = $2, last_error = null where marketplace = $1", [m, summary]);
}

export async function disconnect(m: Marketplace) {
  await sql(
    `update integrations set status = 'desconectado', access_token_enc = null, refresh_token_enc = null,
            access_expires_at = null, refresh_expires_at = null where marketplace = $1`,
    [m],
  );
}

export async function createOAuthState(m: Marketplace, createdBy: string): Promise<string> {
  const state = randomBytes(24).toString("base64url");
  await sql("delete from oauth_states where created_at < now() - interval '1 day'");
  await sql("insert into oauth_states (state, marketplace, created_by) values ($1, $2, $3)", [state, m, createdBy]);
  return state;
}

/** Consome o state (uso único, válido por 15 minutos). */
export async function consumeOAuthState(state: string, m: Marketplace): Promise<string | null> {
  const row = await one<{ created_by: string }>(
    "delete from oauth_states where state = $1 and marketplace = $2 and created_at > now() - interval '15 minutes' returning created_by",
    [state, m],
  );
  return row?.created_by ?? null;
}

export function appUrl(): string {
  const url = process.env.APP_URL;
  if (!url) throw new Error("Configure APP_URL (endereço público do sistema).");
  return url.replace(/\/$/, "");
}

export function callbackUrl(m: Marketplace): string {
  return `${appUrl()}/api/integracoes/callback/${m}`;
}
