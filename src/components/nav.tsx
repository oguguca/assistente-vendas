"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { formatDateTime } from "@/lib/format";
import { cx } from "./ui";

type Item = { href: string; label: string };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Dia a dia",
    items: [
      { href: "/", label: "Início" },
      { href: "/pedidos", label: "Pedidos" },
      { href: "/produtos", label: "Produtos e kits" },
      { href: "/insumos", label: "Insumos" },
    ],
  },
  {
    title: "Preços",
    items: [
      { href: "/precos", label: "Preço de venda" },
      { href: "/simulador", label: "Simular lucro" },
      { href: "/taxas", label: "Taxas dos marketplaces" },
    ],
  },
  {
    title: "Resultados",
    items: [
      { href: "/conciliacao", label: "Taxas cobradas" },
      { href: "/relatorios", label: "Lucro do mês" },
      { href: "/assistente", label: "Assistente IA" },
    ],
  },
  {
    title: "Ajustes",
    items: [
      { href: "/configuracoes", label: "Configurações" },
      { href: "/integracoes", label: "Conectar lojas" },
    ],
  },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Nav({
  name,
  isAdmin,
  expiresAt,
  signOut,
}: {
  name: string;
  isAdmin: boolean;
  expiresAt: string | null;
  signOut: () => Promise<void>;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const groups = isAdmin
    ? GROUPS.map((g) => (g.title === "Ajustes" ? { ...g, items: [...g.items, { href: "/admin", label: "Acessos (tokens)" }] } : g))
    : GROUPS;

  const links = (
    <div className="space-y-4">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.title}</p>
          <ul className="space-y-0.5">
            {g.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(pathname, item.href) ? "page" : undefined}
                  className={cx(
                    "block rounded-md px-3 py-2 text-sm",
                    isActive(pathname, item.href) ? "bg-ink font-medium text-white" : "text-stone-700 hover:bg-stone-200/60",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );

  const footer = (
    <div className="mt-6 border-t border-line pt-4 text-xs text-muted">
      <p className="truncate" title={name}>
        {name}
      </p>
      {expiresAt && <p>Acesso válido até {formatDateTime(expiresAt)}</p>}
      <form action={signOut}>
        <button className="mt-2 underline hover:text-ink">Sair</button>
      </form>
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-paper/95 px-4 py-3 backdrop-blur lg:hidden">
        <Brand />
        <button
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="menu-mobile"
          className="rounded-md border border-line bg-white px-3 py-1.5 text-sm"
        >
          {open ? "Fechar" : "Menu"}
        </button>
      </header>
      {open && (
        <nav id="menu-mobile" className="fixed inset-x-0 top-[calc(57px+env(safe-area-inset-top))] z-20 max-h-[calc(100dvh-57px-env(safe-area-inset-top))] overflow-y-auto border-b border-line bg-paper p-4 shadow-lg lg:hidden">
          {links}
          {footer}
        </nav>
      )}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-line p-4 lg:flex">
        <div className="mb-6 px-3">
          <Brand />
        </div>
        <nav className="flex-1">{links}</nav>
        {footer}
      </aside>
    </>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="flex gap-0.5" aria-hidden>
        <span className="h-2.5 w-2.5 rounded-full bg-cyan" />
        <span className="h-2.5 w-2.5 rounded-full bg-magenta" />
        <span className="h-2.5 w-2.5 rounded-full bg-yellow" />
      </span>
      Assistente de Vendas
    </Link>
  );
}
