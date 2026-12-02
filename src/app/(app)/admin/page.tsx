import { redirect } from "next/navigation";
import { Badge, Button, Card, Empty, PageHeader, Table } from "@/components/ui";
import { tokenStatus, TOKEN_STATUS_LABEL, type TokenRow, type TokenStatus } from "@/lib/access-rules";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { revokeToken } from "./actions";
import { GenerateToken } from "./generate-token";

export const metadata = { title: "Admin" };

const TONE: Record<TokenStatus, "ok" | "info" | "warn" | "bad" | "neutral"> = {
  ativo: "ok",
  aguardando: "info",
  nao_ativado: "neutral",
  expirado: "neutral",
  revogado: "bad",
};

export default async function AdminPage() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/");

  const [tokens, admins] = await Promise.all([
    sql<TokenRow & Record<string, unknown>>("select * from access_tokens order by created_at desc limit 200"),
    sql<{ email: string; name: string | null; created_at: string }>("select email, name, created_at from app_users order by created_at"),
  ]);
  const now = new Date();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Acessos" subtitle="Gere um token para outra pessoa entrar no sistema. Ela tem 2 horas para usar o token, que depois vale 30 dias." />

      <Card title="Novo token de acesso">
        <GenerateToken />
      </Card>

      <Card title="Tokens">
        {tokens.length === 0 ? (
          <Empty>Nenhum token gerado.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Status</th>
                <th>Gerado</th>
                <th>Ativado</th>
                <th>Expira</th>
                <th>Último uso</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tokens.map((t) => {
                const st = tokenStatus(t, now);
                return (
                  <tr key={t.id}>
                    <td>
                      {t.name}
                      <span className="block font-mono text-xs text-muted">{t.token_prefix}…</span>
                    </td>
                    <td>
                      <Badge tone={TONE[st]}>{TOKEN_STATUS_LABEL[st]}</Badge>
                    </td>
                    <td className="text-xs">
                      {formatDateTime(t.created_at)}
                      <span className="block text-muted">por {t.created_by}</span>
                    </td>
                    <td className="text-xs">
                      {t.activated_at ? formatDateTime(t.activated_at) : st === "aguardando" ? `até ${formatDateTime(t.activate_by)}` : "—"}
                    </td>
                    <td className="text-xs">{formatDateTime(t.expires_at)}</td>
                    <td className="text-xs">{formatDateTime(t.last_used_at)}</td>
                    <td className="text-right">
                      {(st === "ativo" || st === "aguardando") && (
                        <form action={revokeToken.bind(null, t.id)}>
                          <Button variant="ghost" type="submit" className="text-bad">
                            Revogar
                          </Button>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <Card title="Administradores">
        <ul className="text-sm">
          {admins.map((a) => (
            <li key={a.email}>
              {a.name ?? a.email} <span className="text-muted">({a.email})</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">
          Outro administrador com e-mail e senha pode ser criado no terminal: npm run criar-usuario -- email &quot;Nome&quot;
        </p>
      </Card>
    </div>
  );
}
