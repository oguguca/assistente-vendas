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
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-5 flex justify-center -space-x-2" aria-hidden>
          <span className="h-9 w-9 rounded-full bg-[#0891b2] mix-blend-multiply dark:mix-blend-screen" />
          <span className="h-9 w-9 rounded-full bg-magenta mix-blend-multiply dark:mix-blend-screen" />
          <span className="h-9 w-9 rounded-full bg-yellow mix-blend-multiply dark:mix-blend-screen" />
        </div>
        <h1 className="text-center text-[28px] font-bold tracking-[-0.02em]">Assistente de Vendas</h1>
        <p className="mb-7 mt-1 text-center text-[15px] text-muted">Custos, taxas, preços e pedidos da loja.</p>
        {hasAdmin ? <LoginForm /> : <CreateAdminForm />}
      </div>
    </main>
  );
}
