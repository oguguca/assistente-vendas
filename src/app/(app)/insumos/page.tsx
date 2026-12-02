import Image from "next/image";
import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { Badge, Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { loadSupplies } from "@/lib/data";
import { daysBetween, formatBRL, formatDate, formatNumber, todayISO } from "@/lib/format";
import type { SupplyKind } from "@/lib/types";
import { deleteSupply } from "./actions";

export const metadata = { title: "Insumos" };

const KINDS: { kind: SupplyKind; label: string; hint: string }[] = [
  { kind: "producao", label: "Para fazer o produto", hint: "papel, tinta, laminação..." },
  { kind: "embalagem", label: "Para embalar o envio", hint: "envelope, caixa, etiqueta, fita..." },
];

function unitCost(v: number) {
  return v < 0.1 ? `R$ ${formatNumber(v, 4)}` : formatBRL(v);
}

export default async function InsumosPage() {
  const supplies = await loadSupplies();
  const today = todayISO();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        title="Insumos"
        subtitle="Tudo o que você compra para fazer e embalar os produtos. O custo de cada um entra no preço."
        actions={
          <LinkButton href="/insumos/novo" variant="primary">
            + Adicionar insumo
          </LinkButton>
        }
      />
      {supplies.length === 0 && <Empty>Nenhum insumo ainda. Clique em “Adicionar insumo”.</Empty>}

      {KINDS.map(({ kind, label, hint }) => {
        const list = supplies.filter((s) => s.kind === kind);
        if (list.length === 0) return null;
        return (
          <Card key={kind} title={`${label} — ${hint}`}>
            <ul className="divide-y divide-line">
              {list.map((s) => {
                const low = s.min_stock > 0 && s.stock <= s.min_stock;
                const priceDay = todayISO(new Date(s.price_updated_at));
                const priceAge = daysBetween(priceDay, today);
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-stone-100">
                      {s.photo_url ? (
                        <Image src={s.photo_url} alt="" fill sizes="48px" unoptimized className="object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-[10px] text-muted">sem foto</span>
                      )}
                    </div>
                    <div className="min-w-48 flex-1">
                      <Link href={`/insumos/${s.id}`} className="font-medium hover:underline">
                        {s.name}
                      </Link>{" "}
                      {s.is_example && <Badge tone="warn">valor de exemplo</Badge>} {low && <Badge tone="bad">estoque baixo</Badge>}
                      <p className="text-xs text-muted">
                        {formatBRL(s.price_paid)} por {formatNumber(s.qty_purchased, 4)} {s.unit} ={" "}
                        <strong className="text-ink">
                          {unitCost(s.unit_cost)} cada {s.unit}
                        </strong>
                        {" · "}
                        <span className={priceAge > 30 ? "text-warn" : undefined}>preço de {formatDate(priceDay)}</span>
                      </p>
                    </div>
                    <p className="text-sm">
                      Estoque: <span className="num">{formatNumber(s.stock, 2)}</span> {s.unit}
                    </p>
                    <div className="flex items-start gap-1">
                      {s.purchase_url && (
                        <a
                          href={s.purchase_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-8 items-center rounded-md border border-line bg-white px-3 text-xs font-medium hover:bg-stone-50"
                        >
                          Ver na loja ↗
                        </a>
                      )}
                      <LinkButton href={`/insumos/${s.id}`} className="min-h-8 px-3 text-xs">
                        Editar
                      </LinkButton>
                      <DeleteButton small action={deleteSupply.bind(null, s.id)} confirmText={`Excluir o insumo "${s.name}"?`} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}
