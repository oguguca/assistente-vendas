import { notFound } from "next/navigation";
import { PricingCard } from "@/components/pricing-card";
import { Alert, Button, Card, DecimalInput, Field, LinkButton, PageHeader } from "@/components/ui";
import { formatBRL, formatNumber } from "@/lib/format";
import { loadPricingContext, priceProduct, productCost } from "@/lib/pricing/service";
import { createClient } from "@/lib/supabase/server";
import { MARKETPLACE_LABEL, MARKETPLACES } from "@/lib/types";
import { saveListedPrices } from "./actions";

export const metadata = { title: "Preço do produto" };

export default async function PrecoProdutoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const pc = await loadPricingContext(db);
  const product = pc.catalog.products.find((p) => p.id === id);
  if (!product) notFound();
  const cost = productCost(pc, id);
  const pricing = await priceProduct(pc, product);
  const save = saveListedPrices.bind(null, id);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title={product.name}
        subtitle={`SKU ${product.sku}${product.is_kit ? " · kit" : ""}`}
        actions={
          <>
            <LinkButton href={`/simulador?produto=${id}`}>Simular outro preço</LinkButton>
            <LinkButton href={`/produtos/${id}`}>Editar produto</LinkButton>
          </>
        }
      />

      <Card title="Custo unitário">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted">Insumos</dt>
            <dd className="num">{formatBRL(cost.supplies)}</dd>
          </div>
          <div>
            <dt className="text-muted">Mão de obra ({formatNumber(cost.minutes, 1)} min)</dt>
            <dd className="num">{formatBRL(cost.labor)}</dd>
          </div>
          <div>
            <dt className="text-muted">Perda</dt>
            <dd className="num">{formatBRL(cost.loss)}</dd>
          </div>
          <div>
            <dt className="text-muted">Embalagem de envio</dt>
            <dd className="num">{formatBRL(cost.packaging)}</dd>
          </div>
        </dl>
        <p className="mt-2 text-sm">
          Total por unidade vendida: <strong className="num">{formatBRL(cost.total)}</strong>
        </p>
        {cost.warnings.length > 0 && (
          <div className="mt-3">
            <Alert tone="warn">{cost.warnings.join(" ")}</Alert>
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {pricing.map((p) => (
          <PricingCard key={p.marketplace} p={p} />
        ))}
      </div>

      <Card title="Preço anunciado hoje (opcional)">
        <form action={save} className="grid gap-4 sm:grid-cols-4">
          {MARKETPLACES.map((m) => {
            const l = pc.listings.find((x) => x.product_id === id && x.marketplace === m);
            return (
              <Field key={m} label={`${MARKETPLACE_LABEL[m]} (R$)`}>
                <DecimalInput name={m} defaultValue={l?.listed_price ?? ""} placeholder="não anunciado" />
              </Field>
            );
          })}
          <div className="flex items-end">
            <Button type="submit">Salvar preços</Button>
          </div>
        </form>
        <p className="mt-2 text-xs text-muted">Com o preço anunciado o sistema mostra o lucro real do anúncio e avisa quando a margem estiver baixa.</p>
      </Card>
    </div>
  );
}
