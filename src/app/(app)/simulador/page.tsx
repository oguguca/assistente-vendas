import { EvaluationLines, FeeSourceLine } from "@/components/pricing-card";
import { PriceBar } from "@/components/price-bar";
import { Alert, Button, Card, DecimalInput, Field, PageHeader, Select } from "@/components/ui";
import { formatBRL, formatPct, parseDecimal } from "@/lib/format";
import { loadPricingContext, simulate } from "@/lib/pricing/service";
import { createClient } from "@/lib/supabase/server";
import { MARKETPLACE_LABEL } from "@/lib/types";

export const metadata = { title: "Simulador de lucro" };

export default async function SimuladorPage({ searchParams }: { searchParams: Promise<{ produto?: string; preco?: string }> }) {
  const sp = await searchParams;
  const db = await createClient();
  const pc = await loadPricingContext(db);
  const products = pc.catalog.products.filter((p) => p.active);
  const product = products.find((p) => p.id === sp.produto) ?? products[0];
  const price = parseDecimal(sp.preco ?? "");
  const results = product && price && price > 0 ? await simulate(pc, product, price) : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Simulador" subtitle="Digite um preço e veja o lucro em cada marketplace, com as taxas do motor do sistema." />
      <Card>
        <form className="grid gap-4 sm:grid-cols-[1fr_200px_auto]" method="get">
          <Field label="Produto ou kit">
            <Select name="produto" defaultValue={product?.id}>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Preço de venda (R$)">
            <DecimalInput name="preco" defaultValue={sp.preco ?? ""} placeholder="29,90" required />
          </Field>
          <div className="flex items-end">
            <Button type="submit">Simular</Button>
          </div>
        </form>
      </Card>

      {sp.preco && (!price || price <= 0) && <Alert tone="bad">Preço inválido. Use o formato 29,90.</Alert>}

      {results && (
        <div className="grid gap-4 lg:grid-cols-3">
          {results.map(({ marketplace, evaluation: ev }) => (
            <Card key={marketplace} title={MARKETPLACE_LABEL[marketplace]}>
              {!ev ? (
                <Alert tone="bad">Sem tabela de taxas vigente.</Alert>
              ) : (
                <>
                  <p className={`text-3xl font-semibold ${ev.profit < 0 ? "text-bad" : ""}`}>{formatBRL(ev.profit)}</p>
                  <p className="text-sm text-muted">
                    de lucro · margem <span className="num">{formatPct(ev.marginPct)}</span>
                    {ev.quote.tierLabel && <> · faixa {ev.quote.tierLabel}</>}
                  </p>
                  <PriceBar evaluation={ev} />
                  <EvaluationLines ev={ev} />
                  <div className="mt-3 space-y-1">
                    {ev.quote.notes.map((n) => (
                      <p key={n} className="text-xs text-warn">
                        {n}
                      </p>
                    ))}
                    <FeeSourceLine p={{ source: ev.quote.source, table: ev.quote.table, fetchedAt: ev.quote.fetchedAt }} />
                  </div>
                </>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
