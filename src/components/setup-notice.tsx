export function isSupabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Tela mostrada enquanto o arquivo .env.local não tem as chaves do Supabase. */
export function SetupNotice() {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold">Configure o banco de dados</h1>
      <p className="mt-2 text-sm text-muted">O sistema está rodando, mas ainda não está ligado a um projeto Supabase.</p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
        <li>
          Crie um projeto gratuito em{" "}
          <a className="text-cyan underline" href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer">
            supabase.com
          </a>
          .
        </li>
        <li>
          No SQL Editor do projeto, rode em ordem os arquivos de <code>supabase/migrations/</code> e, se quiser os dados de exemplo,{" "}
          <code>supabase/seed.sql</code>.
        </li>
        <li>
          Copie <code>.env.example</code> para <code>.env.local</code> e preencha <code>NEXT_PUBLIC_SUPABASE_URL</code>,{" "}
          <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> e <code>SUPABASE_SERVICE_ROLE_KEY</code> (Project Settings → API).
        </li>
        <li>
          Em Authentication → Users, crie os 2 usuários e libere os e-mails:
          <pre className="mt-1 overflow-x-auto rounded bg-white p-2 text-xs">
            insert into public.app_members (email) values (&apos;voce@exemplo.com&apos;), (&apos;socio@exemplo.com&apos;);
          </pre>
        </li>
        <li>Reinicie o servidor (npm run dev).</li>
      </ol>
    </main>
  );
}
