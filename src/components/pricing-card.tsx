import { variantLabel } from "@/components/fee-alert";
import { PriceBar } from "@/components/price-bar";
import { Alert, Badge, Card } from "@/components/ui";
import { formatBRL, formatDate, formatDateTime, formatPct } from "@/lib/format";
import type { Evaluation } from "@/lib/pricing/engine";
import type { MarketplacePricing } from "@/lib/pricing/service";

export function FeeSourceLine({ p }: { p: Pick<MarketplacePricing, "source" | "table" | "fetchedAt"> }) {
  if (p.source === "api") {
    return <p className="text-xs text-muted">Taxa da API oficial do Mercado Livre, consultada em {formatDateTime(p.fetchedAt)}.</p>;
  }
  if (!p.table) return null;
  return (
    <p className="text-xs text-muted">
      {p.table.is_estimate && <Badge tone="warn">ESTIMATIVA — confirme no simulador do Mercado Livre</Badge>}{" "}
      Tabela {variantLabel(p.table.variant)} versão {p.table.version}, vigente desde {formatDate(p.table.valid_from)}, conferida em{" "}
      {formatDate(p.table.last_checked_at)}.
    </p>
  );
}

export function EvaluationLines({ ev }: { ev: Evaluation }) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
      {ev.quote.lines.map((l) => (
        <div key={l.label} className="contents">
          <dt className="text-muted">
            {l.label}
            {l.pct !== undefined && ` (${formatPct(l.pct)})`}
          </dt>
          <dd className="num text-right">{formatBRL(l.amount)}</dd>
        </div>
      ))}
      {ev.shipping > 0 && (
        <>
          <dt className="text-muted">Frete pago pelo vendedor</dt>
          <dd className="num text-right">{formatBRL(ev.shipping)}</dd>
        </>
      )}
      <dt className="text-muted">Imposto</dt>
      <dd className="num text-right">{formatBRL(ev.tax)}</dd>
      <dt className="text-muted">Custo de produção</dt>
      <dd className="num text-right">{formatBRL(ev.production)}</dd>
      <dt className="text-muted">Embalagem</dt>
      <dd className="num text-right">{formatBRL(ev.packaging)}</dd>
      <dt className="text-muted">Rateio de custos fixos</dt>
      <dd className="num text-right">{formatBRL(ev.fixedShare)}</dd>
      <dt className="text-muted">Reserva para devoluções</dt>
      <dd className="num text-right">{formatBRL(ev.reserve)}</dd>
      <dt className="border-t border-line pt-1 font-semibold">Lucro</dt>
      <dd className={`num border-t border-line pt-1 text-right font-semibold ${ev.profit < 0 ? "text-bad" : "text-ok"}`}>
        {formatBRL(ev.profit)}
      </dd>
    </dl>
  );
}

export function PricingCard({ p }: { p: MarketplacePricing }) {
  return (
    <Card title={p.label}>
      {p.infeasible ? (
        <Alert tone="bad" title="Inviável">
          {p.infeasible}
        </Alert>
      ) : p.suggested ? (
        <>
          <p className="text-[13px] font-medium text-muted">Preço sugerido</p>
          <p className="num text-[40px] font-bold leading-tight tracking-[-0.02em]">{formatBRL(p.suggested.price)}</p>
          <p className="mt-1 text-sm">
            Lucro <strong className="num">{formatBRL(p.suggested.profit)}</strong> · margem real{" "}
            <strong className="num">{formatPct(p.suggested.marginPct)}</strong>
          </p>
          {p.minimum && (
            <p className="mt-1 text-sm text-muted">
              Preço mínimo (lucro zero): <span className="num font-medium text-ink">{formatBRL(p.minimum.price)}</span>
            </p>
          )}
          <PriceBar evaluation={p.suggested} />
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-muted">Detalhe das taxas e custos</summary>
            <EvaluationLines ev={p.suggested} />
          </details>
        </>
      ) : (
        <Alert tone="warn">Não foi possível calcular o preço.</Alert>
      )}

      {p.listed && (
        <div className="mt-4 rounded-xl bg-fill/60 p-3">
          <p className="text-sm font-medium">
            Preço anunciado: <span className="num">{formatBRL(p.listed.price)}</span>
          </p>
          <p className="text-sm">
            Lucro <span className={`num font-semibold ${p.listed.profit < 0 ? "text-bad" : ""}`}>{formatBRL(p.listed.profit)}</span> ·
            margem <span className="num">{formatPct(p.listed.marginPct)}</span>
          </p>
        </div>
      )}

      <div className="mt-3 space-y-2">
        {p.warnings.map((w) => (
          <Alert key={w.text} tone={w.severe ? "bad" : "warn"}>
            {w.text}
          </Alert>
        ))}
        {p.kitHint && (
          <Alert tone="info" title="Sugestão: vender em kit">
            {p.kitHint}
          </Alert>
        )}
        {p.notes.map((n) => (
          <p key={n} className="text-xs text-warn">
            {n}
          </p>
        ))}
        <FeeSourceLine p={p} />
      </div>
    </Card>
  );
}
