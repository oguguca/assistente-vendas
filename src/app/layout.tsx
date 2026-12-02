import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Assistente de Vendas",
  description: "Gestão de custos, taxas, preços e pedidos para marketplaces",
  applicationName: "Vendas",
  appleWebApp: { capable: true, title: "Vendas", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Tema escolhido (claro/escuro); sem escolha, segue o sistema.
  const theme = (await cookies()).get("av_tema")?.value;
  return (
    <html lang="pt-BR" className="h-full" data-theme={theme === "light" || theme === "dark" ? theme : undefined}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
