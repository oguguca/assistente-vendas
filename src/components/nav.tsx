"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { formatDateTime } from "@/lib/format";
import { ThemePicker, type Theme } from "./theme-picker";
import { cx } from "./ui";

type IconName =
  | "home" | "bag" | "cube" | "layers" | "tag" | "slider" | "percent" | "check" | "chart" | "sparkle" | "gear" | "link" | "key" | "more";

/** Ícones em traço fino, no espírito dos símbolos do sistema. */
function Icon({ name, className }: { name: IconName; className?: string }) {
  const p = {
    home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
    bag: "M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2",
    cube: "M12 3 4 7v10l8 4 8-4V7l-8-4Zm0 0v18M4 7l8 4 8-4",
    layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
    tag: "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9-9-9Zm5-5h.01",
    slider: "M4 7h10m4 0h2M4 17h4m4 0h8M14 5v4M8 15v4",
    percent: "M19 5 5 19M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
    check: "M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Zm-3.5 9 2.5 2.5 5-5",
    chart: "M4 20V10m6 10V4m6 16v-7m4 7H3",
    sparkle: "M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7Zm7 12c.3 1.6 1 2.3 2.5 2.5-1.5.2-2.2.9-2.5 2.5-.3-1.6-1-2.3-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5Z",
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8-3 2-1-1-3-2 .2-1.3-1.5.4-2.1-2.8-1.4-1.3 1.7h-2L10.7 3 7.9 4.4l.4 2.1L7 8 5 7.8 4 11l2 1-2 1 1 3.2 2-.2 1.3 1.5-.4 2.1 2.8 1.4 1.3-1.7h2l1.3 1.7 2.8-1.4-.4-2.1L19 16l2 .2 1-3.2-2-1Z",
    link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
    key: "M14 10a4 4 0 1 0-3.9 4L4 20v1h3v-2h2v-2h2l1.1-1.1A4 4 0 0 0 14 10Zm2-2h.01",
    more: "M5 12h.01M12 12h.01M19 12h.01",
  }[name];
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === "more" ? 3 : 1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={p} />
    </svg>
  );
}

type Item = { href: string; label: string; icon: IconName };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Dia a dia",
    items: [
      { href: "/", label: "Início", icon: "home" },
      { href: "/pedidos", label: "Pedidos", icon: "bag" },
      { href: "/produtos", label: "Produtos e kits", icon: "cube" },
      { href: "/insumos", label: "Insumos", icon: "layers" },
    ],
  },
  {
    title: "Preços",
    items: [
      { href: "/precos", label: "Preço de venda", icon: "tag" },
      { href: "/simulador", label: "Simular lucro", icon: "slider" },
      { href: "/taxas", label: "Taxas dos marketplaces", icon: "percent" },
    ],
  },
  {
    title: "Resultados",
    items: [
      { href: "/conciliacao", label: "Taxas cobradas", icon: "check" },
      { href: "/relatorios", label: "Lucro do mês", icon: "chart" },
      { href: "/assistente", label: "Assistente IA", icon: "sparkle" },
    ],
  },
  {
    title: "Ajustes",
    items: [
      { href: "/configuracoes", label: "Configurações", icon: "gear" },
      { href: "/integracoes", label: "Conectar lojas", icon: "link" },
    ],
  },
];

/** Abas da barra inferior no celular. */
const TABS: Item[] = [
  { href: "/", label: "Início", icon: "home" },
  { href: "/pedidos", label: "Pedidos", icon: "bag" },
  { href: "/produtos", label: "Produtos", icon: "cube" },
  { href: "/precos", label: "Preços", icon: "tag" },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Nav({
  name,
  isAdmin,
  expiresAt,
  signOut,
  theme,
}: {
  name: string;
  isAdmin: boolean;
  expiresAt: string | null;
  signOut: () => Promise<void>;
  theme: Theme;
}) {
  const pathname = usePathname();
  const [sheet, setSheet] = useState(false);
  const groups = isAdmin
    ? GROUPS.map((g) => (g.title === "Ajustes" ? { ...g, items: [...g.items, { href: "/admin", label: "Acessos", icon: "key" as const }] } : g))
    : GROUPS;
  const inTabs = TABS.some((t) => isActive(pathname, t.href));

  const list = (compact: boolean) => (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="px-2.5 pb-1 text-[12px] font-semibold text-muted">{g.title}</p>
          <ul className={cx(compact ? "space-y-px" : "overflow-hidden rounded-xl bg-surface")}>
            {g.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setSheet(false)}
                    aria-current={active ? "page" : undefined}
                    className={cx(
                      "flex items-center gap-2.5 text-[14px]",
                      compact
                        ? cx("rounded-lg px-2.5 py-[7px]", active ? "bg-accent text-white" : "text-ink hover:bg-fill")
                        : cx("border-b border-line/60 px-4 py-3 text-[16px] last:border-0", active ? "text-accent" : "text-ink"),
                    )}
                  >
                    <Icon name={item.icon} className={cx("h-[18px] w-[18px] shrink-0", compact && !active && "text-accent")} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  const account = (
    <div className="space-y-3 text-[12px] text-muted">
      <div>
        <p className="mb-1 font-medium">Aparência</p>
        <ThemePicker initial={theme} />
      </div>
      <div>
      <p className="truncate font-medium text-ink" title={name}>
        {name}
      </p>
      {expiresAt && <p>Acesso até {formatDateTime(expiresAt)}</p>}
      <form action={signOut}>
        <button className="mt-1 text-accent hover:underline">Sair</button>
      </form>
      </div>
    </div>
  );

  return (
    <>
      {/* Computador: barra lateral translúcida */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line/70 bg-bar px-3 pb-4 pt-5 backdrop-blur-xl backdrop-saturate-150 lg:flex">
        <div className="mb-6 px-2.5">
          <Brand />
        </div>
        <nav className="flex-1 overflow-y-auto" aria-label="Menu">
          {list(true)}
        </nav>
        <div className="mt-4 border-t border-line/70 px-2.5 pt-3">{account}</div>
      </aside>

      {/* Celular: barra de abas embaixo */}
      <nav
        aria-label="Abas"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-bar pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 lg:hidden"
      >
        <ul className="mx-auto flex max-w-lg">
          {TABS.map((t) => {
            const active = isActive(pathname, t.href) && !sheet;
            return (
              <li key={t.href} className="flex-1">
                <Link
                  href={t.href}
                  onClick={() => setSheet(false)}
                  aria-current={active ? "page" : undefined}
                  className={cx("flex flex-col items-center gap-0.5 pb-1 pt-2 text-[10px] font-medium", active ? "text-accent" : "text-muted")}
                >
                  <Icon name={t.icon} className="h-6 w-6" />
                  {t.label}
                </Link>
              </li>
            );
          })}
          <li className="flex-1">
            <button
              type="button"
              onClick={() => setSheet((v) => !v)}
              aria-expanded={sheet}
              aria-controls="mais"
              className={cx("flex w-full flex-col items-center gap-0.5 pb-1 pt-2 text-[10px] font-medium", sheet || !inTabs ? "text-accent" : "text-muted")}
            >
              <Icon name="more" className="h-6 w-6" />
              Mais
            </button>
          </li>
        </ul>
      </nav>

      {sheet && (
        <div className="fixed inset-0 z-20 lg:hidden" role="dialog" aria-modal="true" aria-label="Mais opções">
          <button type="button" aria-label="Fechar" className="absolute inset-0 bg-black/30" onClick={() => setSheet(false)} />
          <div
            id="mais"
            className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-paper px-4 pb-[calc(76px+env(safe-area-inset-bottom))] pt-3"
          >
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-fill-strong" aria-hidden />
            {list(false)}
            <div className="mt-5 rounded-xl bg-surface px-4 py-3">{account}</div>
          </div>
        </div>
      )}
    </>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
      <span className="flex -space-x-1" aria-hidden>
        <span className="h-3 w-3 rounded-full bg-[#0891b2] ink-dot" />
        <span className="h-3 w-3 rounded-full bg-magenta ink-dot" />
        <span className="h-3 w-3 rounded-full bg-yellow ink-dot" />
      </span>
      Assistente de Vendas
    </Link>
  );
}
