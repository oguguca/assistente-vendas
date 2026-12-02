import Link from "next/link";
import { variantLabel } from "@/components/fee-alert";
import { Alert, Badge, Button, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { sql } from "@/lib/db";
import { formatBRL, formatDateTime, formatPct } from "@/lib/format";
import type { Order } from "@/lib/orders/types";
import { feeSuggestions } from "@/lib/reconcile/service";
import { loadSettings } from "@/lib/data";
import { MARKETPLACE_LABEL, MARKETPLACES } from "@/lib/types";
import { markReviewed } from "./actions";
import { RecalcButton } from "./recalc-button";

export const metadata = { title: "Conciliação de taxas" };

export default async function ConciliacaoPage() {
  const [settings, flagged, summary, suggestions] = await Promise.all([
    loadSettings(),
    sql<Order & Record<string, unknown>>(
      `select * from orders where fee_flagged and not fee_reviewed and status <> 'cancelado' order by order_date desc limit 300`,
    ),
    sql<{ marketplace: string; total: number; com_taxa_real: number; divergentes: number; soma_diff: number }>(
      `select marketplace, count(*)::int as total,
              count(*) filter (where fee_actual is not null)::int as com_taxa_real,
              count(*) filter (where fee_flagged and not fee_reviewed)::int as divergentes,
              coalesce(sum(fee_diff) filter (where fee_flagged and not fee_reviewed), 0) as soma_diff
         from orders where status <> 'cancelado' and order_date >= now() - interval '90 days'
        group by marketplace`,
    ),
    feeSuggestions(),
  ]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Taxas cobradas"
        subtitle={`Confere se o marketplace cobrou o que o sistema previu. Avisa quando a diferença passa de ${formatBRL(settings.diff_alert_abs)} ou ${formatPct(settings.diff_alert_pct)}.`}
        actions={<RecalcButton />}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {MARKETPLACES.map((m) => {
          const s = summary.find((x) => x.marketplace === m);
          return (
            <Card key={m} title={MARKETPLACE_LABEL[m]}>
              <p className="text-3xl font-semibold">{s?.divergentes ?? 0}</p>
              <p className="text-sm text-muted">pedidos com taxa divergente (90 dias)</p>
              {s && s.divergentes > 0 && (
                <p className={`mt-1 text-sm font-medium ${s.soma_diff > 0 ? "text-bad" : "text-ok"}`}>
                  {s.soma_diff > 0 ? "Cobrado a mais: " : "Cobrado a menos: "}
                  {formatBRL(Math.abs(s.soma_diff))}
                </p>
              )}
              <p className="mt-2 text-xs text-muted">
                {s ? `${s.com_taxa_real} de ${s.total} pedidos com taxa real informada` : "Sem pedidos"}
              </p>
            </Card>
          );
        })}
      </div>

      {suggestions.length > 0 && (
        <Card title="Sugestões para atualizar as tabelas">
          <div className="space-y-3">
            {suggestions.map((sg) => (
              <Alert key={`${sg.marketplace}-${sg.variant}-${sg.tierMin}`} tone="warn" title={`${MARKETPLACE_LABEL[sg.marketplace]} ${variantLabel(sg.variant)} — ${sg.tierLabel ?? `faixa a partir de ${formatBRL(sg.tierMin)}`}`}>
                <p>
                  Tabela (versão {sg.tableVersion}): {formatPct(sg.current.commission)} + {formatBRL(sg.current.fixed)}. Pelo que foi cobrado em{" "}
                  {sg.points} pedido(s), o valor real parece ser <strong>{formatPct(sg.suggested.commission)} + {formatBRL(sg.suggested.fixed)}</strong>
                  {sg.method === "um_preco" && " (com um preço só, a taxa fixa foi mantida)"}.
                </p>
                <div className="mt-2">
                  <LinkButton
                    href={`/taxas/nova?marketplace=${sg.marketplace}&variant=${sg.variant}&tier=${sg.tierMin}&commission=${sg.suggested.commission}&fixed=${sg.suggested.fixed}`}
                    variant="primary"
                  >
                    Conferir e criar nova versão
                  </LinkButton>
                </div>
              </Alert>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">
            Sempre confira na página oficial antes de salvar: a diferença pode ser campanha, cupom, afiliado ou frete.
          </p>
        </Card>
      )}

      <Card title="Pedidos com taxa divergente">
        {flagged.length === 0 ? (
          <Empty>Nenhuma divergência pendente. As taxas cobradas batem com as previstas.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Pedido</th>
                <th>Data</th>
                <th>Total</th>
                <th>Prevista</th>
                <th>Cobrada</th>
                <th>Diferença</th>
                <th>Lucro real</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {flagged.map((o) => (
                <tr key={o.id} className="bg-red-50">
                  <td>
                    <Link href={`/pedidos/${o.id}`} className="font-medium hover:underline">
                      {o.external_id}
                    </Link>
                    <span className="block text-xs text-muted">{MARKETPLACE_LABEL[o.marketplace]}</span>
                  </td>
                  <td className="whitespace-nowrap text-xs">{formatDateTime(o.order_date)}</td>
                  <td className="num">{formatBRL(o.items_total)}</td>
                  <td className="num">{formatBRL(o.fee_expected)}</td>
                  <td className="num">{formatBRL(o.fee_actual)}</td>
                  <td>
                    <Badge tone="bad">
                      {o.fee_diff !== null && o.fee_diff > 0 ? "+" : ""}
                      {formatBRL(o.fee_diff)}
                    </Badge>
                  </td>
                  <td className={`num ${(o.profit_actual ?? 0) < 0 ? "text-bad" : ""}`}>{formatBRL(o.profit_actual)}</td>
                  <td>
                    <form action={markReviewed.bind(null, o.id)}>
                      <Button type="submit" variant="ghost" className="text-xs">
                        Marcar revisado
                      </Button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <p className="text-sm">
        <Link href="/relatorios" className="underline">
          Relatório mensal: lucro previsto × lucro real →
        </Link>
      </p>
    </div>
  );
}
