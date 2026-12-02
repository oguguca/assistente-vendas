"use server";

import { revalidatePath } from "next/cache";
import { productBlock, shopContext, loadCrafts } from "@/lib/ai/context";
import { generate, parseJson, type ChatMessage } from "@/lib/ai/provider";
import { BASE_RULES, fitTitle, LISTING_LIMITS, riskyTerms } from "@/lib/ai/rules";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadPricingContext } from "@/lib/pricing/service";
import { MARKETPLACE_LABEL, MARKETPLACES, type Marketplace } from "@/lib/types";

export type AiResult<T> = { ok: true; data: T; warnings: string[] } | { ok: false; error: string };

function warn(text: string): string[] {
  const found = riskyTerms(text);
  return found.length
    ? [`Atenção: a resposta cita termos que podem ser marca ou personagem (${found.join(", ")}). Não use sem licença.`]
    : [];
}

async function run<T>(fn: () => Promise<{ data: T; text: string }>): Promise<AiResult<T>> {
  await requireUser();
  try {
    const { data, text } = await fn();
    return { ok: true, data, warnings: warn(text) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro no assistente" };
  }
}

export interface Idea {
  nome: string;
  publico: string;
  faixa_preco: string;
  insumos: string;
  dificuldade: string;
  onde_vender: string;
  envio: string;
  por_que: string;
}

/** Ideias que não são produto de marketplace (serviço, local, sob visita). */
const NOT_A_PRODUCT = /servi[cç]o|instala[cç][aã]o|consultoria|aplica[cç][aã]o no local|entrega local|retirada|or[cç]amento|atendimento|evento presencial|fachada|plotagem de ve[ií]culo|envelopamento/i;

const IDEA_RULES = `REGRAS PARA AS IDEIAS (todas obrigatórias):
- Só PRODUTOS FÍSICOS prontos para anunciar e vender online na Shopee, no TikTok Shop e/ou no Mercado Livre.
- Só o que a gráfica consegue fabricar com os processos listados (pode combinar processos).
- Precisa caber no envio dos marketplaces: leve, embalável em envelope de segurança, tubo ou caixa, sem risco de quebrar.
- Precisa poder ser produzido em série (mesmo modelo para muitos compradores). Personalização simples (nome, frase) é permitida se for feita aqui e enviada pronta.
- NÃO sugira serviços (instalação, aplicação no local, design sob encomenda, orçamento, atendimento presencial), nada que dependa de retirada ou entrega local, nem itens de categorias proibidas ou restritas nos marketplaces.
- NÃO use marcas, logos, personagens, artistas, bandas, times, filmes, jogos ou anime. Só arte própria ou genérica.`;

export async function ideasAction(theme: string): Promise<AiResult<Idea[]>> {
  return run(async () => {
    const crafts = await loadCrafts();
    const text = await generate({
      system: `${BASE_RULES}\n\n${IDEA_RULES}`,
      json: true,
      temperature: 0.9,
      messages: [
        {
          role: "user",
          content: `Processos que a gráfica faz: ${crafts.map((c) => c.name).join("; ")}.
${theme ? `Tema ou público de interesse: ${theme.slice(0, 300)}.` : ""}
Sugira 6 ideias de produtos seguindo TODAS as regras.
Responda APENAS com JSON no formato {"ideias":[{"nome":"","publico":"","faixa_preco":"estimativa em R$, a conferir","insumos":"quais processos e materiais da lista","dificuldade":"baixa|média|alta","onde_vender":"Shopee, TikTok Shop e/ou Mercado Livre, e por quê","envio":"como embalar e enviar","por_que":"por que vende bem online"}]}.`,
        },
      ],
    });
    const parsed = parseJson<{ ideias: Idea[] }>(text);
    // Segunda barreira: descarta o que for serviço ou venda local.
    const ideas = (parsed.ideias ?? []).filter((i) => !NOT_A_PRODUCT.test(`${i.nome} ${i.por_que} ${i.envio ?? ""}`));
    return { data: ideas, text };
  });
}

export async function analyzeAction(productId: string): Promise<AiResult<string>> {
  return run(async () => {
    const pc = await loadPricingContext();
    const product = pc.catalog.products.find((p) => p.id === productId);
    if (!product) throw new Error("Produto não encontrado.");
    const block = await productBlock(pc, product);
    const text = await generate({
      system: BASE_RULES,
      temperature: 0.4,
      messages: [
        {
          role: "user",
          content: `${block}

Com base SOMENTE nesses números do sistema: qual marketplace compensa mais para este produto e por quê? Vale vender em kit? Que cuidado tomar com mudanças de faixa? Responda em até 8 tópicos curtos.`,
        },
      ],
    });
    return { data: text, text };
  });
}

export interface Listing {
  titulo: string;
  descricao: string;
  palavras_chave: string[];
  titulo_cortado: boolean;
  limites: string;
}

export async function listingAction(productId: string, marketplace: Marketplace): Promise<AiResult<Listing>> {
  return run(async () => {
    if (!MARKETPLACES.includes(marketplace)) throw new Error("Marketplace inválido.");
    const [product] = await sql<{ name: string; description: string | null; sku: string; is_kit: boolean; original_art: boolean }>(
      "select name, description, sku, is_kit, original_art from products where id = $1",
      [productId],
    );
    if (!product) throw new Error("Produto não encontrado.");
    const lim = LISTING_LIMITS[marketplace];
    const text = await generate({
      system: BASE_RULES,
      json: true,
      temperature: 0.6,
      messages: [
        {
          role: "user",
          content: `Crie o anúncio para o ${MARKETPLACE_LABEL[marketplace]}.
Produto: ${product.name}${product.is_kit ? " (kit)" : ""}. Descrição interna: ${product.description ?? "—"}.
Limites: título até ${lim.title} caracteres; descrição até ${lim.description} caracteres; até ${lim.keywords} palavras-chave. ${lim.notes}
Não invente medidas, materiais ou garantias que não estejam na descrição. Não cite marcas nem personagens. Não coloque preço.
Responda APENAS com JSON: {"titulo":"","descricao":"","palavras_chave":[""]}.`,
        },
      ],
    });
    const parsed = parseJson<{ titulo: string; descricao: string; palavras_chave: string[] }>(text);
    const t = fitTitle(parsed.titulo ?? "", lim.title);
    return {
      text,
      data: {
        titulo: t.title,
        titulo_cortado: t.cut,
        descricao: (parsed.descricao ?? "").slice(0, lim.description),
        palavras_chave: (parsed.palavras_chave ?? []).slice(0, lim.keywords),
        limites: lim.notes,
      },
    };
  });
}

export async function chatAction(history: ChatMessage[]): Promise<AiResult<string>> {
  return run(async () => {
    const messages = history
      .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    if (!messages.length || messages[messages.length - 1].role !== "user") throw new Error("Escreva uma pergunta.");
    const context = await shopContext();
    const text = await generate({ system: `${BASE_RULES}\n\nDADOS DA LOJA (fonte da verdade):\n${context}`, messages, temperature: 0.5 });
    return { data: text, text };
  });
}

export async function addCraft(form: FormData) {
  await requireUser();
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  if (name) await sql("insert into craft_capabilities (name) values ($1) on conflict (name) do nothing", [name]);
  revalidatePath("/assistente");
}

export async function removeCraft(id: string) {
  await requireUser();
  await sql("delete from craft_capabilities where id = $1", [id]);
  revalidatePath("/assistente");
}
