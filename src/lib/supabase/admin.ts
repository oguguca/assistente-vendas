import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Cliente com a chave service_role. Ignora RLS: usar SOMENTE no servidor,
 * para ler/gravar tokens das integrações e em rotinas agendadas.
 */
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Configure SUPABASE_SERVICE_ROLE_KEY no servidor.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
