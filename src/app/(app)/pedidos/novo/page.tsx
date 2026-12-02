import { ActionForm } from "@/components/action-form";
import { Card, DecimalInput, Field, Input, PageHeader, Select } from "@/components/ui";
import { todayISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MARKETPLACE_LABEL, MARKETPLACES } from "@/lib/types";
import { createManualOrder } from "../actions";

export const metadata = { title: "Lançar pedido" };

export default async function NovoPedidoPage() {
  const db = await createClient();
  const { data: products } = await db.from("products").select("id, name, sku").eq("active", true).order("name");

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Lançar pedido" subtitle="Para pedidos que não vieram pela API nem por planilha." />
      <Card>
        <ActionForm action={createManualOrder} submitLabel="Salvar pedido">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Marketplace">
              <Select name="marketplace" defaultValue="shopee">
                {MARKETPLACES.map((m) => (
                  <option key={m} value={m}>
                    {MARKETPLACE_LABEL[m]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Número do pedido">
              <Input name="external_id" required />
            </Field>
            <Field label="Data">
              <Input type="date" name="order_date" defaultValue={todayISO()} required />
            </Field>
            <Field label="Comprador (opcional)">
              <Input name="buyer_name" />
            </Field>
            <Field label="Produto ou kit" className="sm:col-span-2">
              <Select name="product_id" required>
                {(products ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Quantidade">
              <DecimalInput name="qty" defaultValue={1} required />
            </Field>
            <Field label="Preço unitário pago (R$)" hint="Após o desconto do vendedor">
              <DecimalInput name="unit_price" required />
            </Field>
            <Field label="Taxa cobrada pelo marketplace (R$)" hint="Opcional: veja no detalhe financeiro do pedido">
              <DecimalInput name="fee_actual" />
            </Field>
            <Field label="Frete pago pelo vendedor (R$)" hint="Opcional">
              <DecimalInput name="shipping_seller_actual" />
            </Field>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
