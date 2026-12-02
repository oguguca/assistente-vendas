import Link from "next/link";
import { Badge, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { loadAllVariations } from "@/lib/data";
import { formatBRL, formatPct } from "@/lib/format";
import { loadPricingContext, marketsOf, priceProduct, priceVariants, productCost } from "@/lib/pricing/service";
import { MARKETPLACE_LABEL, MARKETPLACES } from "@/lib/types";
import { variantCosts } from "@/lib/variants";

export const metadata = { title: "Preço de venda" };

export default async function PrecosPage() {
  const [pc, allVariations] = await Promise.all([loadPricingContext(), loadAllVariations()]);
  const products = pc.catalog.products.filter((p) => p.active);
  const rows = await Promise.all(
    products.map(async (product) => {
      const variants = variantCosts(product, pc.catalog, allVariations.filter((v) => v.product_id === product.id));
      if (variants.length) {
        const priced = priceVariants(pc, product, variants);
        const ranges = Object.fromEntries(
          marketsOf(product).map((m) => {
            const prices = priced.map((r) => r.prices[m]?.suggested?.price).filter((p): p is number => typeof p === "number");
            return [m, prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null];
          }),
        );
        return { product, variants: variants.length, ranges, pricing: null, cost: null };
      }
      return { product, variants: 0, ranges: null, pricing: await priceProduct(pc, product), cost: productCost(pc, product.id) };
    }),
  );
  const s = pc.catalog.settings;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Preço de venda"
        subtitle={`Quanto cobrar em cada marketplace para lucrar ${formatPct(s.desired_margin_pct)} (mais ${formatPct(s.safety_margin_pct)} de segurança). Toque no produto para ver os detalhes.`}
        actions={<LinkButton href="/simulador">Simular outro preço</LinkButton>}
      />
      {rows.length === 0 ? (
        <Empty>
          Nenhum produto ativo.{" "}
          <Link className="text-accent" href="/produtos/novo">
            Cadastre um produto
          </Link>
          .
        </Empty>
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <th>Produto</th>
                <th>Custo</th>
                {MARKETPLACES.map((m) => (
                  <th key={m}>{MARKETPLACE_LABEL[m]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ product, variants, ranges, pricing, cost }) => (
                <tr key={product.id}>
                  <td>
                    <Link href={`/precos/${product.id}`} className="font-medium text-ink hover:text-accent">
                      {product.name}
                    </Link>
                    <span className="mt-0.5 flex flex-wrap gap-1 text-[12px] text-muted">
                      {product.sku}
                      {product.is_kit && <Badge tone="info">kit</Badge>}
                      {product.is_custom && <Badge tone="info">personalizado</Badge>}
                      {variants > 0 && <Badge>{variants} variações</Badge>}
                    </span>
                  </td>
                  <td className="num">{cost ? formatBRL(cost.total) : <span className="text-muted">varia</span>}</td>
                  {MARKETPLACES.map((m) => {
                    if (!marketsOf(product).includes(m)) {
                      return (
                        <td key={m} className="text-[12px] text-muted">
                          não vende
                        </td>
                      );
                    }
                    if (ranges) {
                      const r = ranges[m];
                      return (
                        <td key={m} className="num align-top">
                          {r ? (
                            <>
                              <span className="block font-semibold">
                                {r.min === r.max ? formatBRL(r.min) : `${formatBRL(r.min)} a ${formatBRL(r.max)}`}
                              </span>
                              <Link href={`/precos/${product.id}`} className="text-[12px] text-accent">
                                ver cada variação
                              </Link>
                            </>
                          ) : (
                            <Badge tone="bad">inviável</Badge>
                          )}
                        </td>
                      );
                    }
                    const p = pricing?.find((x) => x.marketplace === m);
                    return (
                      <td key={m} className="align-top">
                        {!p || p.infeasible ? (
                          <Badge tone="bad">inviável</Badge>
                        ) : p.suggested ? (
                          <>
                            <span className="num block font-semibold">{formatBRL(p.suggested.price)}</span>
                            <span className="num block text-[12px] text-muted">
                              mínimo {p.minimum ? formatBRL(p.minimum.price) : "—"}, lucro {formatBRL(p.suggested.profit)}
                            </span>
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
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
      <details className="rounded-xl bg-surface p-4 text-[13px] text-muted">
        <summary className="cursor-pointer font-medium text-ink">Como o preço é calculado</summary>
        <p className="mt-2">
          Preço = (custo + embalagem + custos fixos rateados + reserva para devoluções + taxa fixa da faixa) ÷ (1 − comissão − taxas
          adicionais − imposto − margem − margem de segurança). Cada faixa de preço do marketplace é testada e fica o menor preço válido;
          depois o preço arredondado é conferido de novo pelo motor de taxas.
        </p>
      </details>
    </div>
  );
}
