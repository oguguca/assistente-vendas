import Link from "next/link";
import { Alert, Badge, Button, Card, LinkButton, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { isConfigured } from "@/lib/integrations/providers";
import { listIntegrations } from "@/lib/integrations/store";
import { MARKETPLACE_LABEL, MARKETPLACES, type Marketplace } from "@/lib/types";
import { disconnectIntegration } from "./actions";
import { SyncButton } from "./sync-button";

export const metadata = { title: "Integrações" };

const INFO: Record<Marketplace, { what: string; env: string; portal: string }> = {
  mercadolivre: {
    what: "Custos por vender (listing_prices) na precificação, pedidos com a tarifa de venda cobrada e o frete pago pelo vendedor.",
    env: "ML_CLIENT_ID e ML_CLIENT_SECRET",
    portal: "https://developers.mercadolivre.com.br/devcenter",
  },
  shopee: {
    what: "Pedidos e detalhamento financeiro de cada pedido (get_escrow_detail): comissão, taxa de serviço/transação e valor líquido.",
    env: "SHOPEE_PARTNER_ID e SHOPEE_PARTNER_KEY",
    portal: "https://open.shopee.com",
  },
  tiktok: {
    what: "Pedidos e taxas reais de cada pedido pela API de Finance (statements).",
    env: "TIKTOK_APP_KEY, TIKTOK_APP_SECRET e TIKTOK_SERVICE_ID",
    portal: "https://partner.tiktokshop.com",
  },
};

export default async function IntegracoesPage({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const integrations = await listIntegrations();
  const isAdmin = user.role === "admin";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Conectar lojas"
        subtitle="Conectando a loja, os pedidos e as taxas cobradas chegam sozinhos. Sem conectar, importe a planilha em Pedidos."
      />
      {sp.ok && <Alert tone="ok">{MARKETPLACE_LABEL[sp.ok as Marketplace] ?? "Integração"} conectado. Clique em sincronizar para buscar os pedidos.</Alert>}
      {sp.erro && <Alert tone="bad">{sp.erro}</Alert>}

      {MARKETPLACES.map((m) => {
        const i = integrations.find((x) => x.marketplace === m);
        const connected = i?.status === "conectado";
        const configured = isConfigured(m);
        return (
          <Card
            key={m}
            title={
              <span className="flex items-center gap-2 normal-case">
                <span className="text-base text-ink">{MARKETPLACE_LABEL[m]}</span>
                {connected ? <Badge tone="ok">conectado</Badge> : i?.status === "erro" ? <Badge tone="bad">erro</Badge> : <Badge>desconectado</Badge>}
              </span>
            }
          >
            <p className="text-sm text-muted">{INFO[m].what}</p>
            {connected && (
              <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
                <div>
                  <dt className="inline text-muted">Conta: </dt>
                  <dd className="inline">{i?.account_name ?? i?.account_id}</dd>
                </div>
                <div>
                  <dt className="inline text-muted">Última sincronização: </dt>
                  <dd className="inline">{formatDateTime(i?.last_sync_at)}</dd>
                </div>
                {i?.last_sync_summary && <p className="text-xs text-muted sm:col-span-2">{i.last_sync_summary}</p>}
              </dl>
            )}
            {i?.last_error && (
              <div className="mt-3">
                <Alert tone="bad">{i.last_error}</Alert>
              </div>
            )}
            {!configured && (
              <div className="mt-3">
                <Alert tone="warn">
                  Credenciais do app não configuradas no servidor: defina {INFO[m].env} (veja o README). Portal:{" "}
                  <a href={INFO[m].portal} target="_blank" rel="noopener noreferrer" className="underline">
                    {INFO[m].portal}
                  </a>
                </Alert>
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-start gap-2">
              {connected && <SyncButton marketplace={m} />}
              {isAdmin && configured && (
                <LinkButton href={`/api/integracoes/conectar/${m}`} variant={connected ? "ghost" : "primary"} prefetch={false}>
                  {connected ? "Reconectar" : "Conectar"}
                </LinkButton>
              )}
              {isAdmin && connected && (
                <form action={disconnectIntegration.bind(null, m)}>
                  <Button variant="ghost" type="submit">
                    Desconectar
                  </Button>
                </form>
              )}
            </div>
          </Card>
        );
      })}

      <Card title="Plano B">
        <p className="text-sm">
          Sem API? Baixe o relatório financeiro/extrato na central do marketplace e importe em{" "}
          <Link href="/pedidos/importar" className="underline">
            Pedidos, em Importar planilha
          </Link>
          .
        </p>
      </Card>
    </div>
  );
}
