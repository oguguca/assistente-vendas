import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Button, Card, DecimalInput, Field, PageHeader } from "@/components/ui";
import { formatBRL, formatNumber } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Supply } from "@/lib/types";
import { deleteSupply, registerPurchase, saveSupply } from "../actions";
import { SupplyFields } from "../supply-fields";

export const metadata = { title: "Editar insumo" };

type Use = { qty: number; role: string; products: { name: string } | null };

export default async function InsumoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await createClient();
  const { data } = await db.from("supplies").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const s = data as Supply;
  const { data: usesData } = await db.from("product_supplies").select("qty, role, products(name)").eq("supply_id", id);
  const uses = (usesData ?? []) as unknown as Use[];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title={s.name} subtitle={`Custo atual: R$ ${formatNumber(s.unit_cost, 4)} por ${s.unit}`} />
      <Card>
        <ActionForm action={saveSupply.bind(null, id)}>
          <SupplyFields s={s} />
        </ActionForm>
      </Card>

      <Card title="Registrar nova compra">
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
            Atualiza o custo por unidade com o preço desta compra e soma a quantidade ao estoque.
          </p>
        </ActionForm>
      </Card>

      <Card title="Usado em">
        {uses.length > 0 ? (
          <ul className="list-disc pl-5 text-sm">
            {uses.map((u, i) => (
              <li key={i}>
                {u.products?.name} — {formatNumber(Number(u.qty), 4)} {s.unit} ({u.role === "producao" ? "produção" : "embalagem"}) ={" "}
                {formatBRL(Number(u.qty) * s.unit_cost)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Nenhuma ficha técnica usa este insumo.</p>
        )}
      </Card>

      <form action={deleteSupply.bind(null, id)}>
        <Button variant="danger" type="submit">
          Excluir insumo
        </Button>
      </form>
    </div>
  );
}
