import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { DeleteButton } from "@/components/delete-button";
import { Card, DecimalInput, Field, LinkButton, PageHeader } from "@/components/ui";
import { formatBRL, formatNumber } from "@/lib/format";
import { one, sql } from "@/lib/db";
import type { Supply } from "@/lib/types";
import { deleteSupply, registerPurchase, saveSupply } from "../actions";
import { SupplyFields } from "../supply-fields";

export const metadata = { title: "Editar insumo" };

type Use = { qty: number; role: string; product_name: string };

export default async function InsumoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await one<Supply & Record<string, unknown>>("select * from supplies where id = $1", [id]).catch(() => null);
  if (!s) notFound();
  const uses = await sql<Use & Record<string, unknown>>(
    `select ps.qty, ps.role, p.name as product_name
       from product_supplies ps join products p on p.id = ps.product_id
      where ps.supply_id = $1 order by p.name`,
    [id],
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title={s.name}
        subtitle={`Custo atual: R$ ${formatNumber(s.unit_cost, 4)} por ${s.unit}`}
        actions={
          <>
            <LinkButton href="/insumos">← Voltar</LinkButton>
            {s.purchase_url && (
              <a
                href={s.purchase_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center rounded-md border border-line bg-white px-4 text-sm font-medium hover:bg-stone-50"
              >
                Ver preço na loja ↗
              </a>
            )}
          </>
        }
      />
      <Card>
        <ActionForm action={saveSupply.bind(null, id)}>
          <SupplyFields s={s} />
        </ActionForm>
      </Card>

      <Card title="Comprei de novo">
        <ActionForm action={registerPurchase.bind(null, id)} submitLabel="Registrar compra">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Valor pago (R$)">
              <DecimalInput name="price_paid" required />
            </Field>
            <Field label={`Quantidade (${s.unit})`}>
              <DecimalInput name="qty_purchased" required />
            </Field>
          </div>
          <p className="mt-2 text-xs text-muted">
            Atualiza o custo com o preço desta compra e soma a quantidade ao estoque.
          </p>
        </ActionForm>
      </Card>

      <Card title="Usado em">
        {uses.length > 0 ? (
          <ul className="list-disc pl-5 text-sm">
            {uses.map((u, i) => (
              <li key={i}>
                {u.product_name} — {formatNumber(Number(u.qty), 4)} {s.unit} ({u.role === "producao" ? "produção" : "embalagem"}) ={" "}
                {formatBRL(Number(u.qty) * s.unit_cost)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nenhuma ficha técnica usa este insumo.</p>
        )}
      </Card>

      <DeleteButton action={deleteSupply.bind(null, id)} confirmText={`Excluir o insumo "${s.name}"?`} label="Excluir insumo" redirectTo="/insumos" />
    </div>
  );
}
