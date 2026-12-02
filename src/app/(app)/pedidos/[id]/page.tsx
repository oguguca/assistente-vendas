import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { DeleteButton } from "@/components/delete-button";
import { Badge, Card, DecimalInput, Field, Input, LinkButton, PageHeader, Table, Textarea } from "@/components/ui";
import { formatBRL, formatDateTime, todayISO } from "@/lib/format";
import type { Order, OrderItem, OrderStatus } from "@/lib/orders/types";
import { one, sql } from "@/lib/db";
import { MARKETPLACE_LABEL } from "@/lib/types";
import { deleteOrder, saveOrderNotes, updateOrder } from "../actions";
import { StatusSelect } from "../status-select";

export const metadata = { title: "Pedido" };

const FEE_LABEL: Record<string, string> = {
  fee_commission: "Comissão",
  fee_service: "Taxa de serviço / programa de envio",
  fee_transaction: "Taxa de transação",
  fee_fixed: "Taxa fixa",
  fee_affiliate: "Comissão de afiliado",
};

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await one<Order & Record<string, unknown>>("select * from orders where id = $1", [id]).catch(() => null);
  if (!order) notFound();
  const items = await sql<OrderItem & { product_name: string | null } & Record<string, unknown>>(
    `select oi.*, p.name as product_name
       from order_items oi left join products p on p.id = oi.product_id
      where oi.order_id = $1`,
    [id],
  );
  const o = { ...order, order_items: items };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={`Pedido ${o.external_id}`}
        subtitle={`${MARKETPLACE_LABEL[o.marketplace]} · ${formatDateTime(o.order_date)} · origem: ${o.source === "api" ? "API" : o.source === "import" ? "planilha" : "manual"}`}
        actions={
          <>
            <LinkButton href="/pedidos">← Voltar</LinkButton>
            <StatusSelect orderId={o.id} status={o.status as OrderStatus} />
          </>
        }
      />

      <Card title="Itens">
        <Table>
          <thead>
            <tr>
              <th>Item</th>
              <th>SKU</th>
              <th>Qtd</th>
              <th>Preço unit.</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {o.order_items.map((it) => (
              <tr key={it.id}>
                <td>
                  {it.product_name ? (
                    <Link href={`/produtos/${it.product_id}`} className="hover:underline">
                      {it.product_name}
                    </Link>
                  ) : (
                    <>
                      {it.title} <Badge tone="warn">sem produto vinculado</Badge>
                    </>
                  )}
                </td>
                <td className="text-xs">{it.sku ?? it.external_item_id}</td>
                <td className="num">{it.qty}</td>
                <td className="num">{formatBRL(it.unit_price)}</td>
                <td className="num">{formatBRL(it.unit_price * it.qty)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="mt-2 text-sm">
          Total dos itens: <strong className="num">{formatBRL(o.items_total)}</strong>
          {o.seller_discount > 0 && <> · desconto do vendedor {formatBRL(o.seller_discount)}</>}
        </p>
        <p className="mt-1 text-xs text-muted">
          Estoque: {o.stock_produced ? "insumos baixados" : "insumos ainda não baixados"} ·{" "}
          {o.stock_shipped ? "produto e embalagem baixados" : "envio ainda não baixado"}
        </p>
      </Card>

      <Card title="Taxas: previsto × cobrado">
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold">Previsto pelo sistema</h3>
            {o.fee_expected_detail ? (
              <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
                {o.fee_expected_detail.lines.map((l) => (
                  <div key={l.label} className="contents">
                    <dt className="text-muted">{l.label}</dt>
                    <dd className="num text-right">{formatBRL(l.amount)}</dd>
                  </div>
                ))}
                <dt className="font-medium">Total</dt>
                <dd className="num text-right font-medium">{formatBRL(o.fee_expected)}</dd>
                {o.shipping_seller_expected !== null && o.shipping_seller_expected > 0 && (
                  <>
                    <dt className="text-muted">Frete vendedor</dt>
                    <dd className="num text-right">{formatBRL(o.shipping_seller_expected)}</dd>
                  </>
                )}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-muted">Ainda não calculado.</p>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold">Cobrado pelo marketplace</h3>
            {o.fee_actual !== null ? (
              <dl className="mt-2 grid grid-cols-2 gap-1 text-sm">
                {Object.entries(o.fee_actual_detail ?? {}).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted">{FEE_LABEL[k] ?? k}</dt>
                    <dd className="num text-right">{formatBRL(v)}</dd>
                  </div>
                ))}
                <dt className="font-medium">Total</dt>
                <dd className="num text-right font-medium">{formatBRL(o.fee_actual)}</dd>
                {o.shipping_seller_actual !== null && (
                  <>
                    <dt className="text-muted">Frete vendedor</dt>
                    <dd className="num text-right">{formatBRL(o.shipping_seller_actual)}</dd>
                  </>
                )}
                {o.net_received !== null && (
                  <>
                    <dt className="text-muted">Líquido recebido</dt>
                    <dd className="num text-right">{formatBRL(o.net_received)}</dd>
                  </>
                )}
              </dl>
            ) : (
              <p className="mt-2 text-sm text-muted">
                Taxa real ainda não informada. Sincronize a API ou importe o relatório financeiro.
              </p>
            )}
          </div>
        </div>
        {o.fee_flagged && (
          <p className="mt-4 rounded-md border border-red-400 bg-red-50 p-3 text-sm text-red-900">
            Diferença de <strong>{formatBRL(o.fee_diff)}</strong> entre a taxa prevista e a cobrada.{" "}
            <Link href="/conciliacao" className="underline">
              Ver conciliação
            </Link>
          </p>
        )}
        {(o.profit_expected !== null || o.profit_actual !== null) && (
          <p className="mt-3 text-sm">
            Lucro previsto <span className="num font-medium">{formatBRL(o.profit_expected)}</span> · lucro real{" "}
            <span className={`num font-semibold ${(o.profit_actual ?? 0) < 0 ? "text-bad" : ""}`}>{formatBRL(o.profit_actual)}</span>
          </p>
        )}
      </Card>

      <Card title="Corrigir valores">
        <ActionForm action={updateOrder.bind(null, o.id)}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Data do pedido">
              <Input type="date" name="order_date" defaultValue={todayISO(new Date(o.order_date))} required />
            </Field>
            <Field label="Comprador">
              <Input name="buyer_name" defaultValue={o.buyer_name ?? ""} />
            </Field>
            <div />
            <Field label="Taxa cobrada pelo marketplace (R$)" hint="Veja no detalhe financeiro do pedido.">
              <DecimalInput name="fee_actual" defaultValue={o.fee_actual ?? ""} />
            </Field>
            <Field label="Frete que você pagou (R$)">
              <DecimalInput name="shipping_seller_actual" defaultValue={o.shipping_seller_actual ?? ""} />
            </Field>
            <Field label="Valor que você recebeu (R$)">
              <DecimalInput name="net_received" defaultValue={o.net_received ?? ""} />
            </Field>
          </div>
        </ActionForm>
      </Card>

      <Card title="Observações">
        <ActionForm action={saveOrderNotes.bind(null, o.id)}>
          <Textarea name="notes" defaultValue={o.notes ?? ""} />
        </ActionForm>
      </Card>

      <DeleteButton
        action={deleteOrder.bind(null, o.id)}
        confirmText="Excluir este pedido? O estoque que já foi baixado não volta automaticamente."
        label="Excluir pedido"
        redirectTo="/pedidos"
      />
    </div>
  );
}
