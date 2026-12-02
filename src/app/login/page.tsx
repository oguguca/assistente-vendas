import { isAppConfigured, SetupNotice } from "@/components/setup-notice";
import { one } from "@/lib/db";
import { CreateAdminForm, LoginForm } from "./login-form";

export const metadata = { title: "Entrar — Assistente de Vendas" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!isAppConfigured()) return <SetupNotice />;
  const row = await one<{ n: number }>("select count(*)::int as n from app_users");
  const hasAdmin = (row?.n ?? 0) > 0;

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2" aria-hidden>
          <span className="h-3 w-3 rounded-full bg-cyan" />
          <span className="h-3 w-3 rounded-full bg-magenta" />
          <span className="h-3 w-3 rounded-full bg-yellow" />
          <span className="h-3 w-3 rounded-full bg-ink" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Assistente de Vendas</h1>
        <p className="mb-6 mt-1 text-sm text-muted">Custos, taxas, preços e pedidos da loja.</p>
        {hasAdmin ? <LoginForm /> : <CreateAdminForm />}
      </div>
    </main>
  );
}
