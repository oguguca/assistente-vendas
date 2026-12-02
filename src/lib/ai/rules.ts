import type { Marketplace } from "../types";

/** Regras fixas enviadas em toda conversa com a IA. */
export const BASE_RULES = `Você é o assistente de uma pequena loja brasileira que vende produtos de gráfica (adesivos, faixas, banners, impressos) na Shopee, no Mercado Livre e no TikTok Shop. Responda em português do Brasil, de forma prática e curta.

REGRAS OBRIGATÓRIAS:
1. NUNCA calcule taxas, comissões, preços de venda, lucro ou margem de cabeça. Use SOMENTE os números calculados pelo motor de taxas do sistema que vêm no contexto. Se um número não estiver no contexto, diga que é preciso conferir no Simulador do sistema.
2. Sugira apenas produtos com arte própria ou genérica. NUNCA sugira marcas, logos, nomes ou imagens de artistas, bandas, personagens, times, clubes, anime, filmes, jogos ou empresas sem licença: os marketplaces removem esses anúncios e podem suspender a loja.
3. Você não pesquisa preços em tempo real. Faixas de preço de mercado que você citar são estimativas e precisam ser conferidas.
4. Valores em reais com vírgula decimal (ex.: R$ 29,90).`;

/** Limites de anúncio (conferir periodicamente nas regras de cada marketplace). */
export const LISTING_LIMITS: Record<Marketplace, { title: number; description: number; keywords: number; notes: string }> = {
  mercadolivre: { title: 60, description: 50000, keywords: 10, notes: "Título com até 60 caracteres; descrição em texto simples, sem HTML, sem links e sem contatos." },
  shopee: { title: 120, description: 3000, keywords: 18, notes: "Nome do produto com até 120 caracteres; descrição até 3.000 caracteres; até 18 hashtags." },
  tiktok: { title: 255, description: 10000, keywords: 10, notes: "Título entre 25 e 255 caracteres; descrição objetiva, sem links externos." },
};

/**
 * Termos que costumam indicar uso de marca/personagem sem licença.
 * Não é uma lista completa: serve como alerta extra sobre o texto gerado.
 */
const RISKY = [
  "disney", "marvel", "dc comics", "pixar", "pokemon", "pokémon", "hello kitty", "sanrio", "barbie", "harry potter", "star wars",
  "naruto", "dragon ball", "one piece", "demon slayer", "minecraft", "fortnite", "roblox", "mario", "sonic", "stitch", "mickey",
  "minnie", "frozen", "patrulha canina", "peppa", "bluey", "batman", "homem-aranha", "spider-man", "nike", "adidas", "coca-cola",
  "apple", "louis vuitton", "gucci", "chanel", "bts", "taylor swift", "flamengo", "corinthians", "palmeiras", "são paulo fc",
  "vasco", "grêmio", "internacional", "cruzeiro", "atlético mineiro", "santos fc", "nba", "fifa", "copa do mundo", "anime",
];

export function riskyTerms(text: string): string[] {
  const t = text.toLowerCase();
  return RISKY.filter((w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u").test(t));
}

/** Corta o título no limite sem quebrar palavra. */
export function fitTitle(title: string, max: number): { title: string; cut: boolean } {
  const clean = title.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return { title: clean, cut: false };
  const slice = clean.slice(0, max + 1);
  const at = slice.lastIndexOf(" ");
  return { title: (at > max * 0.6 ? slice.slice(0, at) : clean.slice(0, max)).trim(), cut: true };
}
