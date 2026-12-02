import type { MetadataRoute } from "next";

/** Torna o sistema instalável (iPhone: "Adicionar à Tela de Início"; computador: "Instalar app"). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Assistente de Vendas",
    short_name: "Vendas",
    description: "Custos, taxas, preços e pedidos da loja",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#FAF8F5",
    theme_color: "#1C1917",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
