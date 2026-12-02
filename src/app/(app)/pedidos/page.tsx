import Link from "next/link";
import { Badge, Button, Card, Empty, Field, Input, LinkButton, PageHeader, Select, Table } from "@/components/ui";
import { formatBRL, formatDateTime, todayISO } from "@/lib/format";
import { ORDER_STATUS, STATUS_LABEL, type Order, type OrderStatus } from "@/lib/orders/types";
import { sql } from "@/lib/db";
import { MARKETPLACE_LABEL, MARKETPLACES, type Marketplace } from "@/lib/types";
import { StatusSelect } from "./status-select";

export const metadata = { title: "Pedidos" };

type Row = Order & { order_items: { qty: number; title: string | null; sku: string | null; product_id: string | null }[] };

export default async function PedidosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; marketplace?: string; mes?: string; divergentes?: string }>;
}) {
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : todayISO().slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 3)).toISOString();
  const end = new Date(Date.UTC(y, m, 1, 3)).toISOString();

  const where = ["o.order_date >= $1", "o.order_date < $2"];
  const params: unknown[] = [start, end];
  if (sp.status && ORDER_STATUS.some((s) => s.value === sp.status)) {
    params.push(sp.status);
    where.push(`o.status = $${params.length}`);
  }
  if (sp.marketplace && MARKETPLACES.includes(sp.marketplace as Marketplace)) {
    params.push(sp.marketplace);
    where.push(`o.marketplace = $${params.length}`);
  }
  if (sp.divergentes === "1") where.push("o.fee_flagged");
  const orders = await sql<Row & Record<string, unknown>>(
    `select o.*,
            coalesce((select json_agg(json_build_object('qty', oi.qty, 'title', oi.title, 'sku', oi.sku, 'product_id', oi.product_id))
                        from order_items oi where oi.order_id = o.id), '[]'::json) as order_items
       from orders o
      where ${where.join(" and ")}
      order by o.order_date desc
      limit 500`,
    params,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Pedidos"
        subtitle="Mude o status conforme o pedido anda: A produzir → Produzido → Enviado → Entregue. O estoque é atualizado sozinho."
        actions={
          <>
            <LinkButton href="/pedidos/novo">Lançar pedido</LinkButton>
            <LinkButton href="/pedidos/importar" variant="primary">
              Importar planilha
            </LinkButton>
          </>
        }
      />
      <Card>
        <form method="get" className="grid gap-3 sm:grid-cols-5">
          <Field label="Mês">
            <Input type="month" name="mes" defaultValue={month} />
          </Field>
          <Field label="Status">
            <Select name="status" defaultValue={sp.status ?? ""}>
              <option value="">Todos</option>
              {ORDER_STATUS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Marketplace">
            <Select name="marketplace" defaultValue={sp.marketplace ?? ""}>
              <option value="">Todos</option>
              {MARKETPLACES.map((mk) => (
                <option key={mk} value={mk}>
                  {MARKETPLACE_LABEL[mk]}
                </option>
              ))}
            </Select>
          </Field>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input type="checkbox" name="divergentes" value="1" defaultChecked={sp.divergentes === "1"} className="h-4 w-4" />
            Só taxa divergente
          </label>
          <div className="flex items-end">
            <Button type="submit" variant="secondary">
              Filtrar
            </Button>
          </div>
        </form>
      </Card>

      {orders.length === 0 ? (
        <Empty>Nenhum pedido neste filtro. Importe a planilha do marketplace ou conecte as integrações.</Empty>
      ) : (
        <Card>
          <Table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Pedido</th>
                <th>Itens</th>
                <th>Total</th>
                <th>Taxa real</th>
                <th>Lucro</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className={o.fee_flagged && !o.fee_reviewed ? "bg-bad-tint" : undefined}>
                  <td className="whitespace-nowrap text-xs">{formatDateTime(o.order_date)}</td>
                  <td>
                    <Link href={`/pedidos/${o.id}`} className="font-medium hover:underline">
                      {o.external_id}
                    </Link>
                    <span className="block text-xs text-muted">{MARKETPLACE_LABEL[o.marketplace]}</span>
                  </td>
                  <td className="max-w-64 text-xs">
                    {o.order_items.map((it, i) => (
                      <span key={i} className="block truncate">
                        {it.qty}× {it.title ?? it.sku}
                        {!it.product_id && <Badge tone="warn">sem vínculo</Badge>}
                      </span>
                    ))}
                  </td>
                  <td className="num">{formatBRL(o.items_total)}</td>
                  <td className="num">
                    {o.fee_actual === null ? <span className="text-muted">—</span> : formatBRL(o.fee_actual)}
                    {o.fee_flagged && (
                      <span className="block">
                        <Badge tone="bad">{o.fee_diff !== null && o.fee_diff > 0 ? "+" : ""}{formatBRL(o.fee_diff)}</Badge>
                      </span>
                    )}
                  </td>
                  <td className={`num ${(o.profit_actual ?? o.profit_expected ?? 0) < 0 ? "text-bad" : ""}`}>
                    {formatBRL(o.profit_actual ?? o.profit_expected)}
                  </td>
                  <td>
                    <StatusSelect orderId={o.id} status={o.status as OrderStatus} />
                    <span className="sr-only">{STATUS_LABEL[o.status as OrderStatus]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
