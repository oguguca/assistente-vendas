import Link from "next/link";
import { Badge, Card, Empty, LinkButton, PageHeader, Table } from "@/components/ui";
import { loadSupplies } from "@/lib/data";
import { formatBRL, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { SupplyKind } from "@/lib/types";

export const metadata = { title: "Insumos" };

const KINDS: { kind: SupplyKind; label: string }[] = [
  { kind: "producao", label: "Produção" },
  { kind: "embalagem", label: "Embalagem" },
];

export default async function InsumosPage() {
  const db = await createClient();
  const supplies = await loadSupplies(db);
  const low = supplies.filter((s) => s.min_stock > 0 && s.stock <= s.min_stock);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Insumos"
        subtitle="Tudo o que é comprado para produzir e embalar."
        actions={
          <LinkButton href="/insumos/novo" variant="primary">
            Novo insumo
          </LinkButton>
        }
      />
      {low.length > 0 && (
        <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <strong>Estoque baixo:</strong> {low.map((s) => s.name).join(", ")}.
        </div>
      )}
      {supplies.length === 0 ? (
        <Empty>Nenhum insumo cadastrado.</Empty>
      ) : (
        KINDS.map(({ kind, label }) => (
          <Card key={kind} title={label}>
            <Table>
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Última compra</th>
                  <th>Custo por unidade</th>
                  <th>Estoque</th>
                  <th>Mínimo</th>
                </tr>
              </thead>
              <tbody>
                {supplies
                  .filter((s) => s.kind === kind)
                  .map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/insumos/${s.id}`} className="font-medium hover:underline">
                          {s.name}
                        </Link>{" "}
                        {s.is_example && <Badge tone="warn">exemplo</Badge>}
                      </td>
                      <td className="num">
                        {formatBRL(s.price_paid)} / {formatNumber(s.qty_purchased, 4)} {s.unit}
                      </td>
                      <td className="num">
                        {s.unit_cost < 0.1 ? `R$ ${formatNumber(s.unit_cost, 4)}` : formatBRL(s.unit_cost)} / {s.unit}
                      </td>
                      <td className="num">
                        {formatNumber(s.stock, 2)}{" "}
                        {s.min_stock > 0 && s.stock <= s.min_stock && <Badge tone="bad">baixo</Badge>}
                      </td>
                      <td className="num">{formatNumber(s.min_stock, 2)}</td>
                    </tr>
                  ))}
              </tbody>
            </Table>
          </Card>
        ))
      )}
    </div>
  );
}
