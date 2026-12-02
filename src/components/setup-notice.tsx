export function isAppConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 32);
}

/** Tela mostrada enquanto o .env.local não tem o banco e o segredo de login. */
export function SetupNotice() {
  return (
    <main className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-semibold">Configure o banco de dados</h1>
      <p className="mt-2 text-sm text-muted">O sistema está rodando, mas ainda não está ligado ao banco.</p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
        <li>
          Crie um projeto em{" "}
          <a className="text-cyan underline" href="https://console.neon.tech" target="_blank" rel="noopener noreferrer">
            neon.tech
          </a>{" "}
          e copie a string de conexão (pooled).
        </li>
        <li>
          Copie <code>.env.example</code> para <code>.env.local</code> e preencha <code>DATABASE_URL</code> e <code>AUTH_SECRET</code>{" "}
          (texto aleatório com 32+ caracteres).
        </li>
        <li>
          Rode <code>npm run db:migrate -- --seed</code> e depois <code>npm run criar-usuario -- seu@email.com &quot;Seu nome&quot;</code>.
        </li>
        <li>Reinicie o servidor (npm run dev).</li>
      </ol>
    </main>
  );
}
