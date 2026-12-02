import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { Badge, Card, Empty, LinkButton, PageHeader } from "@/components/ui";
import { loadSupplies } from "@/lib/data";
import { formatBRL, formatNumber } from "@/lib/format";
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
                return (
                  <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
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
                      </p>
                    </div>
                    <p className="text-sm">
                      Estoque: <span className="num">{formatNumber(s.stock, 2)}</span> {s.unit}
                    </p>
                    <div className="flex items-start gap-1">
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
