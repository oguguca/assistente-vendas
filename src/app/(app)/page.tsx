import Link from "next/link";
import { StaleFeesAlert } from "@/components/fee-alert";
import { Alert, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { loadFeeTables, loadProducts, loadSettings, loadSupplies } from "@/lib/data";
import { sql } from "@/lib/db";
import { currentTables, staleTables } from "@/lib/fees/engine";
import { formatBRL, formatDateTime, formatNumber, formatPct, todayISO } from "@/lib/format";
import { listIntegrations } from "@/lib/integrations/store";
import { STATUS_LABEL, type OrderStatus } from "@/lib/orders/types";
import { MARKETPLACE_LABEL, MARKETPLACES, type Marketplace } from "@/lib/types";

export const metadata = { title: "Início" };

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "bad" | "ok" }) {
  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-1 text-3xl font-semibold tracking-tight ${tone === "bad" ? "text-bad" : ""}`}>{value}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

export default async function DashboardPage() {
  const today = todayISO();
  const [y, m] = today.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 3)).toISOString();
  const end = new Date(Date.UTC(y, m, 1, 3)).toISOString();

  const [settings, tables, supplies, products, byMarket, top, pending, flagged, integrations] = await Promise.all([
    loadSettings(),
    loadFeeTables(),
    loadSupplies(),
    loadProducts(),
    sql<{ marketplace: Marketplace; pedidos: number; faturamento: number; lucro: number }>(
      `select marketplace, count(*)::int as pedidos, coalesce(sum(items_total), 0) as faturamento,
              coalesce(sum(coalesce(profit_actual, profit_expected)), 0) as lucro
         from orders where order_date >= $1 and order_date < $2 and status <> 'cancelado'
        group by marketplace`,
      [start, end],
    ),
    sql<{ name: string; product_id: string; qtd: number; receita: number }>(
      `select coalesce(p.name, oi.title, oi.sku) as name, oi.product_id, sum(oi.qty)::int as qtd, sum(oi.qty * oi.unit_price) as receita
         from order_items oi join orders o on o.id = oi.order_id left join products p on p.id = oi.product_id
        where o.order_date >= $1 and o.order_date < $2 and o.status <> 'cancelado'
        group by 1, 2 order by qtd desc limit 5`,
      [start, end],
    ),
    sql<{ id: string; external_id: string; marketplace: Marketplace; order_date: string; status: OrderStatus; itens: string }>(
      `select o.id, o.external_id, o.marketplace, o.order_date, o.status,
              coalesce((select string_agg(oi.qty || '× ' || coalesce(oi.title, oi.sku, '?'), ', ') from order_items oi where oi.order_id = o.id), '') as itens
         from orders o where o.status in ('a_produzir', 'produzido') order by o.order_date asc limit 15`,
    ),
    sql<{ n: number; soma: number }>(
      "select count(*)::int as n, coalesce(sum(fee_diff), 0) as soma from orders where fee_flagged and not fee_reviewed and status <> 'cancelado'",
    ),
    listIntegrations(),
  ]);

  const stale = staleTables(currentTables(tables, today), today, settings.fee_check_max_days);
  const lowSupplies = supplies.filter((s) => s.min_stock > 0 && s.stock <= s.min_stock);
  const lowProducts = products.filter((p) => p.active && p.min_stock > 0 && p.stock <= p.min_stock);
  const examples = supplies.filter((s) => s.is_example).length;
  const mlConnected = integrations.some((i) => i.marketplace === "mercadolivre" && i.status === "conectado");
  const integErrors = integrations.filter((i) => i.last_error);

  const revenue = byMarket.reduce((s, r) => s + r.faturamento, 0);
  const profit = byMarket.reduce((s, r) => s + r.lucro, 0);
  const orders = byMarket.reduce((s, r) => s + r.pedidos, 0);
  const maxRevenue = Math.max(1, ...byMarket.map((r) => r.faturamento));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Início" subtitle={`Como está a loja em ${MONTHS[m - 1]} de ${y}. Os avisos abaixo mostram o que precisa de atenção.`} />

      <div className="space-y-3">
        <StaleFeesAlert stale={stale} maxDays={settings.fee_check_max_days} />
        {flagged[0].n > 0 && (
          <Alert tone="bad" title={`${flagged[0].n} pedido(s) com taxa divergente`}>
            A taxa cobrada não bate com a prevista ({flagged[0].soma > 0 ? "cobrado a mais" : "diferença"}: {formatBRL(Math.abs(flagged[0].soma))}).{" "}
            <Link href="/conciliacao" className="font-medium underline">
              Ver conciliação
            </Link>
          </Alert>
        )}
        {(lowSupplies.length > 0 || lowProducts.length > 0) && (
          <Alert tone="warn" title="Estoque baixo">
            {[...lowSupplies.map((s) => `${s.name} (${formatNumber(s.stock, 2)} ${s.unit})`), ...lowProducts.map((p) => `${p.name} (${p.stock} un.)`)].join(" · ")}
          </Alert>
        )}
        {!mlConnected && (
          <Alert tone="warn">
            Mercado Livre sem API conectada: os preços do ML usam a tabela marcada como ESTIMATIVA. Confirme no simulador do Mercado Livre ou{" "}
            <Link href="/integracoes" className="underline">
              conecte a integração
            </Link>
            .
          </Alert>
        )}
        {integErrors.map((i) => (
          <Alert key={i.marketplace} tone="bad">
            Integração {MARKETPLACE_LABEL[i.marketplace]}: {i.last_error}
          </Alert>
        ))}
        {examples > 0 && (
          <Alert tone="info">
            {examples} insumo(s) ainda com preço de exemplo.{" "}
            <Link href="/insumos" className="underline">
              Atualize com os valores reais
            </Link>{" "}
            para o custo e o preço ficarem certos.
          </Alert>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Faturamento do mês" value={formatBRL(revenue)} note={`${orders} pedido(s)`} />
        <Stat label="Lucro real do mês" value={formatBRL(profit)} tone={profit < 0 ? "bad" : undefined} note="taxas cobradas quando já informadas" />
        <Stat label="Margem real" value={revenue > 0 ? formatPct((profit / revenue) * 100) : "—"} note={`meta ${formatPct(settings.desired_margin_pct)}`} />
        <Stat label="A enviar" value={String(pending.length)} note="a produzir ou produzidos" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Por marketplace">
          {byMarket.length === 0 ? (
            <Empty>Nenhum pedido neste mês.</Empty>
          ) : (
            <ul className="space-y-3">
              {MARKETPLACES.map((mk) => {
                const r = byMarket.find((x) => x.marketplace === mk);
                if (!r) return null;
                return (
                  <li key={mk}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-medium">{MARKETPLACE_LABEL[mk]}</span>
                      <span className="num">
                        {formatBRL(r.faturamento)} · lucro <span className={r.lucro < 0 ? "text-bad" : ""}>{formatBRL(r.lucro)}</span>
                      </span>
                    </div>
                    <div className="mt-1 h-2 rounded-full bg-stone-100" aria-hidden>
                      <div className="h-2 rounded-full bg-[#257de0]" style={{ width: `${(r.faturamento / maxRevenue) * 100}%` }} />
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {r.pedidos} pedido(s) · margem {r.faturamento > 0 ? formatPct((r.lucro / r.faturamento) * 100) : "—"}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4">
            <LinkButton href="/relatorios">Relatório completo</LinkButton>
          </div>
        </Card>

        <Card title="Mais vendidos no mês">
          {top.length === 0 ? (
            <Empty>Sem vendas ainda.</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Qtd</th>
                  <th>Receita</th>
                </tr>
              </thead>
              <tbody>
                {top.map((t) => (
                  <tr key={`${t.product_id}-${t.name}`}>
                    <td>{t.product_id ? <Link href={`/produtos/${t.product_id}`} className="hover:underline">{t.name}</Link> : t.name}</td>
                    <td className="num">{t.qtd}</td>
                    <td className="num">{formatBRL(t.receita)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      </div>

      <Card title="Pedidos pendentes de envio" actions={<LinkButton href="/pedidos?status=a_produzir">Ver todos</LinkButton>}>
        {pending.length === 0 ? (
          <Empty>Nada pendente. Tudo enviado!</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Pedido</th>
                <th>Itens</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((o) => (
                <tr key={o.id}>
                  <td className="whitespace-nowrap text-xs">{formatDateTime(o.order_date)}</td>
                  <td>
                    <Link href={`/pedidos/${o.id}`} className="font-medium hover:underline">
                      {o.external_id}
                    </Link>
                    <span className="block text-xs text-muted">{MARKETPLACE_LABEL[o.marketplace]}</span>
                  </td>
                  <td className="max-w-80 truncate text-xs">{o.itens}</td>
                  <td className="text-sm">{STATUS_LABEL[o.status]}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
