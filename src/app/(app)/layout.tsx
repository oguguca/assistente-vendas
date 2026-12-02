import { redirect } from "next/navigation";
import { Nav } from "@/components/nav";
import { isSupabaseConfigured, SetupNotice } from "@/components/setup-notice";
import { createClient } from "@/lib/supabase/server";

async function signOut() {
  "use server";
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured()) return <SetupNotice />;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined) ?? "";
  if (!email) redirect("/login");

  const { data: isMember } = await supabase.rpc("is_member");

  return (
    <div className="lg:flex">
      <Nav email={email} signOut={signOut} />
      <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
        {isMember ? (
          children
        ) : (
          <div className="mx-auto max-w-lg rounded-md border border-red-400 bg-red-50 p-4 text-sm text-red-900">
            <p className="font-semibold">Usuário sem acesso</p>
            <p className="mt-1">
              O e-mail {email} não está na lista de membros autorizados. No Supabase, rode:
            </p>
            <pre className="mt-2 overflow-x-auto rounded bg-white p-2 text-xs">
              insert into public.app_members (email) values (&apos;{email.toLowerCase()}&apos;);
            </pre>
          </div>
        )}
      </main>
    </div>
  );
}
