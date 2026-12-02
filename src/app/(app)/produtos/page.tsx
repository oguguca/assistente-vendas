import Image from "next/image";
import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { Badge, Button, Empty, LinkButton, PageHeader } from "@/components/ui";
import { computeCost } from "@/lib/costs";
import { loadCatalog } from "@/lib/data";
import { formatBRL } from "@/lib/format";
import { deleteProduct, duplicateProduct } from "./actions";

export const metadata = { title: "Produtos e kits" };

export default async function ProdutosPage() {
  const catalog = await loadCatalog();

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Produtos e kits"
        subtitle="O que você vende. Kit é um conjunto de unidades numa embalagem só, que paga a taxa fixa uma vez."
        actions={
          <>
            <LinkButton href="/produtos/novo?kit=1">Adicionar kit</LinkButton>
            <LinkButton href="/produtos/novo" variant="primary">
              Adicionar produto
            </LinkButton>
          </>
        }
      />
      {catalog.products.length === 0 ? (
        <Empty>Nenhum produto ainda. Toque em “Adicionar produto” para cadastrar o primeiro.</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.products.map((p) => {
            const cost = computeCost(p.id, catalog);
            const low = p.min_stock > 0 && p.stock <= p.min_stock;
            return (
              <li key={p.id} className="flex flex-col rounded-xl bg-surface p-3">
                <Link href={`/produtos/${p.id}`} className="flex gap-3">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[10px] bg-fill">
                    {p.photo_url ? (
                      <Image src={p.photo_url} alt={p.name} fill sizes="80px" unoptimized className="object-cover" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-[11px] text-muted">sem foto</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[15px] font-semibold leading-snug">{p.name}</p>
                    <p className="text-[12px] text-muted">{p.sku}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {p.is_kit && <Badge tone="info">kit</Badge>}
                      {!p.active && <Badge>inativo</Badge>}
                      {p.is_example && <Badge tone="warn">exemplo</Badge>}
                      {!p.original_art && <Badge tone="bad">arte sem licença?</Badge>}
                      {low && <Badge tone="bad">estoque baixo</Badge>}
                    </div>
                    <p className="mt-1 text-[13px] text-muted">
                      Custo <strong className="num text-ink">{formatBRL(cost.total)}</strong>
                      {!p.is_kit && (
                        <>
                          {", estoque "}
                          <span className="num text-ink">{p.stock}</span>
                        </>
                      )}
                    </p>
                  </div>
                </Link>
                <div className="mt-3 flex flex-wrap items-start gap-1.5 border-t border-line/60 pt-3">
                  <LinkButton href={`/produtos/${p.id}`} className="min-h-8 px-3 text-[13px]">
                    Editar
                  </LinkButton>
                  <LinkButton href={`/precos/${p.id}`} className="min-h-8 px-3 text-[13px]">
                    Preços
                  </LinkButton>
                  <form action={duplicateProduct.bind(null, p.id)}>
                    <Button type="submit" variant="ghost" className="min-h-8 px-3 text-[13px]">
                      Duplicar
                    </Button>
                  </form>
                  <DeleteButton small action={deleteProduct.bind(null, p.id)} confirmText={`Excluir "${p.name}"? Os pedidos antigos continuam salvos.`} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
