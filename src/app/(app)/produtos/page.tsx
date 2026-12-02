import Image from "next/image";
import Link from "next/link";
import { Badge, Empty, LinkButton, PageHeader } from "@/components/ui";
import { computeCost } from "@/lib/costs";
import { loadCatalog } from "@/lib/data";
import { formatBRL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Produtos e kits" };

export default async function ProdutosPage() {
  const db = await createClient();
  const catalog = await loadCatalog(db);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Produtos e kits"
        subtitle="Kits juntam várias unidades em uma única embalagem e diluem a taxa fixa por item."
        actions={
          <>
            <LinkButton href="/produtos/novo?kit=1">Novo kit</LinkButton>
            <LinkButton href="/produtos/novo" variant="primary">
              Novo produto
            </LinkButton>
          </>
        }
      />
      {catalog.products.length === 0 ? (
        <Empty>Nenhum produto cadastrado.</Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.products.map((p) => {
            const cost = computeCost(p.id, catalog);
            const low = p.min_stock > 0 && p.stock <= p.min_stock;
            return (
              <li key={p.id} className="flex gap-3 rounded-lg border border-line bg-white p-3 shadow-sm">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md bg-stone-100">
                  {p.photo_url ? (
                    <Image src={p.photo_url} alt={p.name} fill sizes="80px" className="object-cover" />
                  ) : (
                    <span className="flex h-full items-center justify-center text-xs text-muted">sem foto</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/produtos/${p.id}`} className="line-clamp-2 font-medium hover:underline">
                    {p.name}
                  </Link>
                  <p className="text-xs text-muted">{p.sku}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {p.is_kit && <Badge tone="info">kit</Badge>}
                    {!p.active && <Badge>inativo</Badge>}
                    {p.is_example && <Badge tone="warn">exemplo</Badge>}
                    {!p.original_art && <Badge tone="bad">arte sem licença?</Badge>}
                    {low && <Badge tone="bad">estoque baixo</Badge>}
                  </div>
                  <p className="mt-1 text-sm">
                    Custo <span className="num">{formatBRL(cost.total)}</span> · estoque <span className="num">{p.stock}</span>
                  </p>
                  <Link href={`/precos/${p.id}`} className="text-xs text-cyan underline">
                    Ver preços
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
