import { StaleFeesAlert, variantLabel } from "@/components/fee-alert";
import { Alert, Badge, Card, LinkButton, PageHeader, Table } from "@/components/ui";
import { loadFeeTables, loadSettings } from "@/lib/data";
import { currentTables, staleTables } from "@/lib/fees/engine";
import type { FeeTable, FeeTier } from "@/lib/fees/types";
import { daysBetween, formatBRL, formatDate, formatPct, todayISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MARKETPLACE_LABEL } from "@/lib/types";
import { CheckButton } from "./check-button";

export const metadata = { title: "Tabelas de taxas" };

function TiersTable({ tiers }: { tiers: FeeTier[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Faixa de preço</th>
          <th>Comissão</th>
          <th>Taxa fixa</th>
          <th>Adicional</th>
        </tr>
      </thead>
      <tbody>
        {tiers.map((t) => (
          <tr key={t.id ?? t.price_min}>
            <td>
              {t.label ?? `${formatBRL(t.price_min)} a ${t.price_max === null ? "∞" : formatBRL(t.price_max)}`}
            </td>
            <td className="num">{formatPct(t.commission_pct)}</td>
            <td className="num">{formatBRL(t.fixed_fee)}</td>
            <td className="num">
              {t.additional_pct > 0 ? (
                <>
                  {formatPct(t.additional_pct)}
                  {t.additional_cap !== null && <> (máx. {formatBRL(t.additional_cap)})</>}
                  {t.additional_label && <span className="block text-xs text-muted">{t.additional_label}</span>}
                </>
              ) : (
                "—"
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function TableCard({ table, history, today, maxDays }: { table: FeeTable; history: FeeTable[]; today: string; maxDays: number }) {
  const days = daysBetween(table.last_checked_at, today);
  const stale = days > maxDays;
  return (
    <Card
      title={
        <span className="flex flex-wrap items-center gap-2 normal-case">
          <span className="text-base text-ink">
            {MARKETPLACE_LABEL[table.marketplace]} {variantLabel(table.variant)}
          </span>
          <Badge tone="info">versão {table.version}</Badge>
          {table.is_estimate && <Badge tone="warn">ESTIMATIVA</Badge>}
          {stale ? <Badge tone="bad">conferida há {days} dias</Badge> : <Badge tone="ok">conferida há {days} dias</Badge>}
        </span>
      }
    >
      <dl className="mb-3 grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="inline text-muted">Vigente desde: </dt>
          <dd className="inline">{formatDate(table.valid_from)}</dd>
        </div>
        <div>
          <dt className="inline text-muted">Última conferência: </dt>
          <dd className="inline">{formatDate(table.last_checked_at)}</dd>
        </div>
      </dl>
      {table.notes && <p className="mb-3 text-sm text-muted">{table.notes}</p>}
      {table.marketplace === "shopee" && table.params.cpf_high_volume_fee ? (
        <p className="mb-3 text-sm">
          Vendedor CPF com mais de 450 pedidos em 90 dias: + {formatBRL(Number(table.params.cpf_high_volume_fee))} por item.
        </p>
      ) : null}
      {table.marketplace === "mercadolivre" && (
        <p className="mb-3 text-sm">
          Frete grátis pago pelo vendedor a partir de {formatBRL(Number(table.params.free_shipping_min_price ?? 79))}.
          Com a API conectada, o sistema usa a resposta oficial de <code>listing_prices</code>; esta tabela é só o plano B.
        </p>
      )}
      <TiersTable tiers={table.tiers} />
      <div className="mt-3 text-sm">
        <span className="text-muted">Fonte: </span>
        {table.source_urls.map((u, i) => (
          <span key={u}>
            {i > 0 && " · "}
            <a href={u} target="_blank" rel="noopener noreferrer" className="break-all text-cyan underline">
              {u.replace(/^https?:\/\//, "")}
            </a>
          </span>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <CheckButton tableId={table.id} />
        <LinkButton href={`/taxas/nova?marketplace=${table.marketplace}&variant=${table.variant}`} variant="primary">
          Taxa mudou: criar nova versão
        </LinkButton>
      </div>
      {history.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-muted">Histórico ({history.length} outras versões)</summary>
          <div className="mt-3 space-y-4">
            {history.map((h) => (
              <div key={h.id} className="rounded-md border border-line p-3">
                <p className="mb-2 font-medium">
                  Versão {h.version} — vigente desde {formatDate(h.valid_from)}
                  {h.valid_from > today && <Badge tone="info">futura</Badge>}
                  <span className="text-muted"> · criada por {h.created_by ?? "—"}</span>
                </p>
                <TiersTable tiers={h.tiers} />
              </div>
            ))}
          </div>
        </details>
      )}
    </Card>
  );
}

export default async function TaxasPage() {
  const db = await createClient();
  const [tables, settings] = await Promise.all([loadFeeTables(db), loadSettings(db)]);
  const today = todayISO();
  const current = currentTables(tables, today).sort((a, b) => a.marketplace.localeCompare(b.marketplace) || a.variant.localeCompare(b.variant));
  const stale = staleTables(current, today, settings.fee_check_max_days);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Tabelas de taxas"
        subtitle="Cada mudança de taxa vira uma nova versão. O histórico fica guardado e cada pedido usa a versão vigente na data da venda."
      />
      <StaleFeesAlert stale={stale} maxDays={settings.fee_check_max_days} />
      {current.length === 0 && <Alert tone="bad">Nenhuma tabela de taxas cadastrada. Rode as migrations do banco.</Alert>}
      {current.map((t) => (
        <TableCard
          key={t.id}
          table={t}
          today={today}
          maxDays={settings.fee_check_max_days}
          history={tables.filter((h) => h.marketplace === t.marketplace && h.variant === t.variant && h.id !== t.id)}
        />
      ))}
    </div>
  );
}
