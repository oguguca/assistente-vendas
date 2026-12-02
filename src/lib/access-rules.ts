/** Regras dos tokens de acesso (sem dependências de servidor, para testes). */

export const ACTIVATION_HOURS = 2;
export const TOKEN_DAYS = 30;

export interface TokenRow {
  id: string;
  name: string;
  token_prefix: string;
  created_by: string;
  created_at: string;
  activate_by: string;
  activated_at: string | null;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
}

export type TokenStatus = "aguardando" | "ativo" | "nao_ativado" | "expirado" | "revogado";

export const TOKEN_STATUS_LABEL: Record<TokenStatus, string> = {
  aguardando: "Aguardando ativação",
  ativo: "Ativo",
  nao_ativado: "Expirou sem ativação",
  expirado: "Expirado",
  revogado: "Revogado",
};

export function tokenStatus(t: Pick<TokenRow, "activate_by" | "activated_at" | "expires_at" | "revoked_at">, now = new Date()): TokenStatus {
  if (t.revoked_at) return "revogado";
  if (!t.activated_at) return now.getTime() <= new Date(t.activate_by).getTime() ? "aguardando" : "nao_ativado";
  if (t.expires_at && now.getTime() > new Date(t.expires_at).getTime()) return "expirado";
  return "ativo";
}

/** Data de expiração quando o token é ativado agora. */
export function expiryFromActivation(now = new Date()): Date {
  return new Date(now.getTime() + TOKEN_DAYS * 86_400_000);
}

/** Formato do token: "AV-" + 32 caracteres base64url. */
export function looksLikeToken(raw: string): boolean {
  return /^AV-[A-Za-z0-9_-]{32}$/.test(raw.trim());
}
