import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { authorizeUrl } from "@/lib/integrations/providers";
import { createOAuthState } from "@/lib/integrations/store";
import { MARKETPLACES, type Marketplace } from "@/lib/types";

/** Inicia o OAuth: redireciona para a tela de autorização do marketplace. */
export async function GET(_req: Request, { params }: { params: Promise<{ marketplace: string }> }) {
  const user = await currentUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Apenas administradores conectam integrações." }, { status: 403 });
  const { marketplace } = await params;
  if (!MARKETPLACES.includes(marketplace as Marketplace)) return NextResponse.json({ error: "Marketplace inválido" }, { status: 404 });
  try {
    const state = await createOAuthState(marketplace as Marketplace, user.id);
    return NextResponse.redirect(authorizeUrl(marketplace as Marketplace, state));
  } catch (e) {
    const msg = encodeURIComponent(e instanceof Error ? e.message : "Erro");
    return NextResponse.redirect(new URL(`/integracoes?erro=${msg}`, _req.url));
  }
}
