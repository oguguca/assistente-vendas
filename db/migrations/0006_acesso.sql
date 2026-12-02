-- =====================================================================
-- 0006 - Papéis e tokens de acesso
-- =====================================================================

-- Contas com e-mail e senha são administradoras (a primeira é criada na tela de login).
alter table public.app_users
  add column role text not null default 'admin' check (role in ('admin'));

-- Tokens gerados na aba Admin. Quem tem o token usa o sistema (sem a aba Admin).
-- Guardamos só o hash SHA-256; o token aparece uma única vez, ao ser gerado.
create table public.access_tokens (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  token_hash text not null unique,
  token_prefix text not null,
  created_by text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz
);

create index access_tokens_active_idx on public.access_tokens (token_hash) where revoked_at is null;
