import { Button, Card, Empty, Field, Input, PageHeader, Table } from "@/components/ui";
import { sql } from "@/lib/db";
import { formatBRL, formatPct, todayISO } from "@/lib/format";
import { MARKETPLACE_LABEL, type Marketplace } from "@/lib/types";

export const metadata = { title: "Relatórios" };

interface Row {
  marketplace: Marketplace;
  pedidos: number;
  faturamento: number;
  taxa_prevista: number;
  taxa_real: number;
  com_taxa_real: number;
  lucro_previsto: number;
  lucro_real: number;
  divergentes: number;
}

export default async function RelatoriosPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : todayISO().slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 3)).toISOString();
  const end = new Date(Date.UTC(y, m, 1, 3)).toISOString();

  const rows = await sql<Row & Record<string, unknown>>(
    `select marketplace,
            count(*)::int as pedidos,
            coalesce(sum(items_total), 0) as faturamento,
            coalesce(sum(fee_expected), 0) as taxa_prevista,
            coalesce(sum(fee_actual), 0) as taxa_real,
            count(fee_actual)::int as com_taxa_real,
            coalesce(sum(profit_expected), 0) as lucro_previsto,
            coalesce(sum(coalesce(profit_actual, profit_expected)), 0) as lucro_real,
            count(*) filter (where fee_flagged)::int as divergentes
       from orders
      where order_date >= $1 and order_date < $2 and status not in ('cancelado')
      group by marketplace
      order by marketplace`,
    [start, end],
  );
  const total = rows.reduce(
    (t, r) => ({
      pedidos: t.pedidos + r.pedidos,
      faturamento: t.faturamento + r.faturamento,
      lucro_previsto: t.lucro_previsto + r.lucro_previsto,
      lucro_real: t.lucro_real + r.lucro_real,
    }),
    { pedidos: 0, faturamento: 0, lucro_previsto: 0, lucro_real: 0 },
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Relatório mensal" subtitle="Lucro previsto (taxas do sistema) × lucro real (taxas cobradas), por marketplace. Pedidos cancelados ficam de fora." />
      <Card>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <Field label="Mês">
            <Input type="month" name="mes" defaultValue={month} />
          </Field>
          <Button type="submit" variant="secondary">
            Ver
          </Button>
        </form>
      </Card>

      {rows.length === 0 ? (
        <Empty>Nenhum pedido neste mês.</Empty>
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <th>Marketplace</th>
                <th>Pedidos</th>
                <th>Faturamento</th>
                <th>Taxa prevista</th>
                <th>Taxa real</th>
                <th>Lucro previsto</th>
                <th>Lucro real</th>
                <th>Diferença</th>
                <th>Margem real</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const diff = r.lucro_real - r.lucro_previsto;
                return (
                  <tr key={r.marketplace}>
                    <td className="font-medium">{MARKETPLACE_LABEL[r.marketplace]}</td>
                    <td className="num">
                      {r.pedidos}
                      {r.divergentes > 0 && <span className="block text-xs text-bad">{r.divergentes} divergente(s)</span>}
                    </td>
                    <td className="num">{formatBRL(r.faturamento)}</td>
                    <td className="num">{formatBRL(r.taxa_prevista)}</td>
                    <td className="num">
                      {formatBRL(r.taxa_real)}
                      {r.com_taxa_real < r.pedidos && (
                        <span className="block text-xs text-muted">
                          {r.com_taxa_real}/{r.pedidos} com taxa real
                        </span>
                      )}
                    </td>
                    <td className="num">{formatBRL(r.lucro_previsto)}</td>
                    <td className={`num font-semibold ${r.lucro_real < 0 ? "text-bad" : ""}`}>{formatBRL(r.lucro_real)}</td>
                    <td className={`num ${diff < -0.005 ? "text-bad" : diff > 0.005 ? "text-ok" : ""}`}>
                      {diff > 0 ? "+" : ""}
                      {formatBRL(diff)}
                    </td>
                    <td className="num">{r.faturamento > 0 ? formatPct((r.lucro_real / r.faturamento) * 100) : "—"}</td>
                  </tr>
                );
              })}
              <tr className="font-semibold">
                <td>Total</td>
                <td className="num">{total.pedidos}</td>
                <td className="num">{formatBRL(total.faturamento)}</td>
                <td />
                <td />
                <td className="num">{formatBRL(total.lucro_previsto)}</td>
                <td className="num">{formatBRL(total.lucro_real)}</td>
                <td className="num">{formatBRL(total.lucro_real - total.lucro_previsto)}</td>
                <td className="num">{total.faturamento > 0 ? formatPct((total.lucro_real / total.faturamento) * 100) : "—"}</td>
              </tr>
            </tbody>
          </Table>
          <p className="mt-3 text-xs text-muted">
            Lucro real usa a taxa cobrada quando já informada (API ou relatório financeiro); sem ela, repete o previsto.
          </p>
        </Card>
      )}
    </div>
  );
}
