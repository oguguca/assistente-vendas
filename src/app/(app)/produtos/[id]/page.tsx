import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { DeleteButton } from "@/components/delete-button";
import { PhotoInput } from "@/components/photo-input";
import { Alert, Button, Card, DecimalInput, Field, LinkButton, PageHeader } from "@/components/ui";
import { computeCost } from "@/lib/costs";
import { loadCatalog, loadVariations } from "@/lib/data";
import { sizeLabel } from "@/lib/variants";
import { formatBRL } from "@/lib/format";
import { produceStock } from "../../pedidos/actions";
import { deleteProduct, duplicateProduct, updateProduct, uploadPhoto } from "../actions";
import { CompositionEditor } from "../composition-editor";
import { ProductFields } from "../product-fields";

export const metadata = { title: "Produto" };

export default async function ProdutoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ copia?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const [catalog, variationValues] = await Promise.all([loadCatalog(), loadVariations(id)]);
  const variations = {
    quantities: variationValues.filter((v) => v.axis === "quantidade").map((v) => v.qty).join(", "),
    sizes: variationValues
      .filter((v) => v.axis === "tamanho")
      .map((v) => sizeLabel(Number(v.width_cm), Number(v.height_cm)).replace(" cm", ""))
      .join(", "),
  };
  const p = catalog.products.find((x) => x.id === id);
  if (!p) notFound();
  const cost = computeCost(id, catalog);
  const what = p.is_kit ? "kit" : "produto";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={p.name}
        subtitle={`Custo de cada unidade: ${formatBRL(cost.total)}`}
        actions={
          <>
            <LinkButton href="/produtos">Voltar</LinkButton>
            <form action={duplicateProduct.bind(null, id)}>
              <Button type="submit" variant="secondary">
                Duplicar
              </Button>
            </form>
            <LinkButton href={`/precos/${id}`} variant="primary">
              Ver preço de venda
            </LinkButton>
          </>
        }
      />
      {sp.copia && <Alert tone="ok">Cópia criada. Ajuste o nome, o código (SKU) e o que mudar.</Alert>}
      {!p.original_art && (
        <Alert tone="bad" title="Atenção com direitos de imagem">
          Produtos com marcas, logos, personagens, artistas, bandas ou times sem licença são removidos pelos marketplaces e podem
          suspender a loja.
        </Alert>
      )}

      <Card title={`1. Dados do ${what}`}>
        <ActionForm action={updateProduct.bind(null, id)}>
          <ProductFields p={p} isKit={p.is_kit} variations={variations} />
        </ActionForm>
      </Card>

      <Card title={p.is_kit ? "2. O que vai no kit e a embalagem" : "2. Do que é feito e como é embalado"} className="scroll-mt-4">
        <div id="composicao" />
        <CompositionEditor
          productId={id}
          isKit={p.is_kit}
          perSheet={p.cost_basis === "folha"}
          supplies={catalog.supplies.map((s) => ({ id: s.id, name: s.name, unit: s.unit, unit_cost: s.unit_cost, kind: s.kind }))}
          products={catalog.products
            .filter((x) => !x.is_kit && x.id !== id)
            .map((x) => ({ id: x.id, name: x.name, productionCost: computeCost(x.id, catalog).production }))}
          initialSupplies={catalog.productSupplies
            .filter((r) => r.product_id === id)
            .map((r) => ({ supply_id: r.supply_id, role: r.role, qty: r.qty }))}
          initialKitItems={catalog.kitItems.filter((k) => k.kit_id === id).map((k) => ({ product_id: k.product_id, qty: k.qty }))}
        />
        <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-line pt-3 text-sm sm:grid-cols-5">
          <div>
            <dt className="text-muted">Insumos</dt>
            <dd className="num">{formatBRL(cost.supplies)}</dd>
          </div>
          <div>
            <dt className="text-muted">Mão de obra</dt>
            <dd className="num">{formatBRL(cost.labor)}</dd>
          </div>
          <div>
            <dt className="text-muted">Perda</dt>
            <dd className="num">{formatBRL(cost.loss)}</dd>
          </div>
          <div>
            <dt className="text-muted">Embalagem</dt>
            <dd className="num">{formatBRL(cost.packaging)}</dd>
          </div>
          <div>
            <dt className="text-muted">Custo total</dt>
            <dd className="num font-semibold">{formatBRL(cost.total)}</dd>
          </div>
        </dl>
        {cost.warnings.length > 0 && <p className="mt-2 text-xs text-warn">{cost.warnings.join(" ")}</p>}
      </Card>

      {!p.is_kit && (
        <Card title={`3. Produzi mais (estoque atual: ${p.stock})`}>
          <ActionForm action={produceStock.bind(null, id)} submitLabel="Registrar produção">
            <Field label="Quantas unidades você fez?" hint="Os insumos saem do estoque e as unidades entram no estoque do produto.">
              <DecimalInput name="qty" defaultValue={1} required className="max-w-40" />
            </Field>
          </ActionForm>
        </Card>
      )}

      <Card title={p.is_kit ? "3. Foto" : "4. Foto"}>
        <ActionForm action={uploadPhoto.bind(null, id)} submitLabel={p.photo_url ? "Trocar foto" : "Salvar foto"}>
          <PhotoInput current={p.photo_url} label="Foto do produto" />
        </ActionForm>
      </Card>

      <DeleteButton
        action={deleteProduct.bind(null, id)}
        confirmText={`Excluir "${p.name}"? Os pedidos antigos continuam salvos.`}
        label={`Excluir ${what}`}
        redirectTo="/produtos"
      />
    </div>
  );
}
