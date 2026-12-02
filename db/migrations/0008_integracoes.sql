-- =====================================================================
-- 0008 - Integrações com as APIs dos marketplaces
-- =====================================================================

-- Um registro por marketplace. Tokens guardados CRIPTOGRAFADOS (AES-256-GCM)
-- com a chave TOKEN_ENCRYPTION_KEY, que fica só no servidor.
create table public.integrations (
  marketplace text primary key check (marketplace in ('shopee', 'tiktok', 'mercadolivre')),
  status text not null default 'desconectado' check (status in ('desconectado', 'conectado', 'erro')),
  account_id text,
  account_name text,
  access_token_enc text,
  refresh_token_enc text,
  access_expires_at timestamptz,
  refresh_expires_at timestamptz,
  extra jsonb not null default '{}'::jsonb,
  last_sync_at timestamptz,
  last_sync_summary text,
  last_error text,
  connected_by text,
  updated_at timestamptz not null default now()
);

create trigger integrations_updated_at before update on public.integrations
  for each row execute function public.set_updated_at();

-- "state" do OAuth (proteção contra CSRF), válido por 15 minutos.
create table public.oauth_states (
  state text primary key,
  marketplace text not null,
  created_by text not null,
  created_at timestamptz not null default now()
);
