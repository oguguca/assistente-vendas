-- =====================================================================
-- 0007 - Validade dos tokens: 2 horas para ativar, 30 dias após ativado
-- =====================================================================

alter table public.access_tokens
  add column activate_by timestamptz,
  add column activated_at timestamptz;

update public.access_tokens set activate_by = created_at + interval '2 hours' where activate_by is null;

alter table public.access_tokens
  alter column activate_by set not null,
  alter column activate_by set default now() + interval '2 hours';

comment on column public.access_tokens.activate_by is 'Prazo para o primeiro uso; depois disso, sem ativação, o token expira.';
comment on column public.access_tokens.expires_at is 'Definido na ativação: ativado_em + 30 dias.';
