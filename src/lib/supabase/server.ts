import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";

/** Cliente com a sessão do usuário logado (respeita RLS). */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = supabaseEnv();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Chamado a partir de um Server Component: o proxy renova a sessão.
        }
      },
    },
  });
}

/** Garante usuário logado e membro autorizado; devolve o cliente e o e-mail. */
export async function requireMember() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase();
  if (!email) throw new Error("Sessão expirada. Entre novamente.");
  const { data: ok } = await supabase.rpc("is_member");
  if (!ok) throw new Error("Seu usuário não está autorizado. Peça para incluir seu e-mail em app_members.");
  return { supabase, email };
}
