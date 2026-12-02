import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { exchangeCode } from "@/lib/integrations/providers";
import { consumeOAuthState, setIntegrationError } from "@/lib/integrations/store";
import { MARKETPLACES, type Marketplace } from "@/lib/types";

/** Retorno do OAuth: troca o código pelo token e guarda criptografado. */
export async function GET(req: Request, { params }: { params: Promise<{ marketplace: string }> }) {
  const { marketplace } = await params;
  const url = new URL(req.url);
  const back = (q: string) => NextResponse.redirect(new URL(`/integracoes?${q}`, url));
  if (!MARKETPLACES.includes(marketplace as Marketplace)) return back("erro=Marketplace%20inv%C3%A1lido");
  const m = marketplace as Marketplace;

  const user = await currentUser();
  if (!user || user.role !== "admin") return back("erro=Entre%20como%20administrador%20e%20tente%20de%20novo");

  const state = url.searchParams.get("state") ?? "";
  const createdBy = state ? await consumeOAuthState(state, m) : null;
  if (!createdBy) return back("erro=Autoriza%C3%A7%C3%A3o%20expirada%20ou%20inv%C3%A1lida.%20Tente%20conectar%20de%20novo.");

  try {
    await exchangeCode(m, url.searchParams, user.id);
    return back(`ok=${m}`);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Erro ao conectar";
    await setIntegrationError(m, msg);
    return back(`erro=${encodeURIComponent(msg)}`);
  }
}
