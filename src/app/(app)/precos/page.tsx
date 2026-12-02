import Link from "next/link";
import { Alert, Badge, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { formatBRL, formatPct } from "@/lib/format";
import { loadPricingContext, priceProduct, productCost } from "@/lib/pricing/service";
import { createClient } from "@/lib/supabase/server";
import { MARKETPLACE_LABEL, MARKETPLACES } from "@/lib/types";

export const metadata = { title: "Precificação" };

export default async function PrecosPage() {
  const db = await createClient();
  const pc = await loadPricingContext(db);
  const products = pc.catalog.products.filter((p) => p.active);
  const rows = await Promise.all(
    products.map(async (product) => ({ product, cost: productCost(pc, product.id), pricing: await priceProduct(pc, product) })),
  );
  const s = pc.catalog.settings;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Precificação"
        subtitle={`Margem desejada ${formatPct(s.desired_margin_pct)} + margem de segurança ${formatPct(s.safety_margin_pct)}. Preços arredondados para ,${s.price_ending}.`}
        actions={<LinkButton href="/simulador">Abrir simulador</LinkButton>}
      />
      <Alert tone="info">
        Preço = (custo + embalagem + custo fixo rateado + reserva + taxa fixa da faixa) ÷ (1 − comissão − taxas adicionais − imposto − margem − margem de segurança).
        Cada faixa é testada e o menor preço válido é escolhido; depois o preço arredondado é conferido de novo pelo motor de taxas.
      </Alert>
      {rows.length === 0 ? (
        <Empty>
          Nenhum produto ativo. <Link className="underline" href="/produtos/novo">Cadastre um produto</Link>.
        </Empty>
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <th>Produto</th>
                <th>Custo + emb.</th>
                {MARKETPLACES.map((m) => (
                  <th key={m}>{MARKETPLACE_LABEL[m]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ product, cost, pricing }) => (
                <tr key={product.id}>
                  <td>
                    <Link href={`/precos/${product.id}`} className="font-medium underline-offset-2 hover:underline">
                      {product.name}
                    </Link>
                    <span className="block text-xs text-muted">
                      {product.sku} {product.is_kit && <Badge tone="info">kit</Badge>}
                    </span>
                  </td>
                  <td className="num">{formatBRL(cost.total)}</td>
                  {pricing.map((p) => (
                    <td key={p.marketplace} className="align-top">
                      {p.infeasible ? (
                        <Badge tone="bad">inviável</Badge>
                      ) : p.suggested ? (
                        <>
                          <span className="num block font-semibold">{formatBRL(p.suggested.price)}</span>
                          <span className="num block text-xs text-muted">mín. {p.minimum ? formatBRL(p.minimum.price) : "—"}</span>
                          <span className="num block text-xs">lucro {formatBRL(p.suggested.profit)}</span>
                          <span className="mt-1 flex flex-wrap gap-1">
                            {p.source === "estimativa" && <Badge tone="warn">estimativa</Badge>}
                            {p.warnings.some((w) => w.severe) && <Badge tone="bad">atenção</Badge>}
                            {p.kitHint && <Badge tone="info">kit?</Badge>}
                          </span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
