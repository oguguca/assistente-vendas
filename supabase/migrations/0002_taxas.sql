-- =====================================================================
-- 0002 - Motor de taxas: tabelas versionadas por marketplace
-- =====================================================================

-- Uma linha por VERSÃO de tabela. Nunca se altera uma taxa: cria-se nova versão.
create table public.fee_tables (
  id uuid primary key default gen_random_uuid(),
  marketplace text not null check (marketplace in ('shopee', 'tiktok', 'mercadolivre')),
  -- Mercado Livre: gold_special (Clássico) ou gold_pro (Premium). Demais: 'padrao'.
  variant text not null default 'padrao',
  version int not null check (version > 0),
  valid_from date not null,
  last_checked_at date not null,
  source_urls text[] not null default '{}',
  is_estimate boolean not null default false,
  notes text,
  -- Regras específicas do marketplace (ex.: Shopee cpf_high_volume_fee).
  params jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  created_by text,
  unique (marketplace, variant, version)
);

create index fee_tables_lookup_idx on public.fee_tables (marketplace, variant, valid_from desc, version desc);

-- Faixas de preço de cada versão.
create table public.fee_tiers (
  id uuid primary key default gen_random_uuid(),
  fee_table_id uuid not null references public.fee_tables(id) on delete cascade,
  label text,
  price_min numeric(12,2) not null default 0 check (price_min >= 0),
  price_max numeric(12,2) check (price_max is null or price_max >= price_min),
  commission_pct numeric(7,3) not null default 0 check (commission_pct >= 0 and commission_pct < 100),
  fixed_fee numeric(12,2) not null default 0 check (fixed_fee >= 0),
  additional_pct numeric(7,3) not null default 0 check (additional_pct >= 0 and additional_pct < 100),
  -- Teto em R$ por item da taxa adicional (ex.: TikTok, Programa de Taxa de Envio = R$ 50,00).
  additional_cap numeric(12,2) check (additional_cap is null or additional_cap >= 0),
  additional_label text
);

create index fee_tiers_table_idx on public.fee_tiers (fee_table_id, price_min);

-- Histórico de conferências das tabelas (quem conferiu e quando).
create table public.fee_table_checks (
  id uuid primary key default gen_random_uuid(),
  fee_table_id uuid not null references public.fee_tables(id) on delete cascade,
  checked_at date not null,
  checked_by text,
  note text,
  created_at timestamptz not null default now()
);

-- Respostas da API de custos por vender do Mercado Livre (guardadas com data e hora).
create table public.ml_fee_quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  price numeric(12,2) not null,
  category_id text not null,
  listing_type_id text not null,
  logistic_type text not null,
  shipping_mode text not null,
  sale_fee_amount numeric(12,2),
  percentage_fee numeric(7,3),
  fixed_fee numeric(12,2),
  response jsonb not null
);

create index ml_fee_quotes_lookup_idx on public.ml_fee_quotes
  (category_id, listing_type_id, logistic_type, shipping_mode, price, created_at desc);

-- Respostas da API de custo de envio (frete pago pelo vendedor) do Mercado Livre.
create table public.ml_shipping_quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  product_id uuid references public.products(id) on delete set null,
  price numeric(12,2) not null,
  dimensions text not null,
  listing_type_id text not null,
  logistic_type text not null,
  shipping_mode text not null,
  seller_cost numeric(12,2),
  response jsonb not null
);

create index ml_shipping_quotes_lookup_idx on public.ml_shipping_quotes
  (dimensions, listing_type_id, logistic_type, shipping_mode, price, created_at desc);

-- ---------------------------------------------------------------------
-- Proteção do histórico: faixas publicadas não podem ser alteradas,
-- e de uma versão só se altera a data de conferência e as observações.
-- ---------------------------------------------------------------------
create or replace function public.block_fee_tier_update()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Faixas de taxa não podem ser alteradas. Crie uma nova versão da tabela.';
end;
$$;

create trigger fee_tiers_no_update before update on public.fee_tiers
  for each row execute function public.block_fee_tier_update();

create or replace function public.guard_fee_table_update()
returns trigger
language plpgsql
as $$
begin
  if new.marketplace is distinct from old.marketplace
     or new.variant is distinct from old.variant
     or new.version is distinct from old.version
     or new.valid_from is distinct from old.valid_from
     or new.params is distinct from old.params
     or new.is_estimate is distinct from old.is_estimate
     or new.source_urls is distinct from old.source_urls then
    raise exception 'Para mudar taxas, vigência ou regras, crie uma nova versão da tabela.';
  end if;
  return new;
end;
$$;

create trigger fee_tables_guard before update on public.fee_tables
  for each row execute function public.guard_fee_table_update();

-- Cria uma nova versão (tabela + faixas) de forma atômica.
-- p_tiers: [{label, price_min, price_max, commission_pct, fixed_fee, additional_pct, additional_cap, additional_label}]
create or replace function public.create_fee_table_version(
  p_marketplace text,
  p_variant text,
  p_valid_from date,
  p_last_checked_at date,
  p_source_urls text[],
  p_is_estimate boolean,
  p_notes text,
  p_params jsonb,
  p_tiers jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id uuid;
  v_version int;
  v_tier jsonb;
begin
  if not public.is_member() then
    raise exception 'Acesso negado';
  end if;
  if jsonb_typeof(p_tiers) <> 'array' or jsonb_array_length(p_tiers) = 0 then
    raise exception 'Informe ao menos uma faixa de preço.';
  end if;

  perform pg_advisory_xact_lock(hashtext('fee_tables:' || p_marketplace || ':' || p_variant));

  select coalesce(max(version), 0) + 1 into v_version
  from public.fee_tables
  where marketplace = p_marketplace and variant = coalesce(p_variant, 'padrao');

  insert into public.fee_tables (marketplace, variant, version, valid_from, last_checked_at,
                                 source_urls, is_estimate, notes, params, created_by)
  values (p_marketplace, coalesce(p_variant, 'padrao'), v_version, p_valid_from, p_last_checked_at,
          coalesce(p_source_urls, '{}'), coalesce(p_is_estimate, false), p_notes,
          coalesce(p_params, '{}'::jsonb), auth.jwt() ->> 'email')
  returning id into v_id;

  for v_tier in select * from jsonb_array_elements(p_tiers)
  loop
    insert into public.fee_tiers (fee_table_id, label, price_min, price_max, commission_pct, fixed_fee,
                                  additional_pct, additional_cap, additional_label)
    values (
      v_id,
      v_tier ->> 'label',
      coalesce((v_tier ->> 'price_min')::numeric, 0),
      (v_tier ->> 'price_max')::numeric,
      coalesce((v_tier ->> 'commission_pct')::numeric, 0),
      coalesce((v_tier ->> 'fixed_fee')::numeric, 0),
      coalesce((v_tier ->> 'additional_pct')::numeric, 0),
      (v_tier ->> 'additional_cap')::numeric,
      v_tier ->> 'additional_label'
    );
  end loop;

  insert into public.fee_table_checks (fee_table_id, checked_at, checked_by, note)
  values (v_id, p_last_checked_at, auth.jwt() ->> 'email', 'Versão criada');

  return v_id;
end;
$$;

grant execute on function public.create_fee_table_version(text, text, date, date, text[], boolean, text, jsonb, jsonb) to authenticated;

-- RLS
do $$
declare t text;
begin
  foreach t in array array['fee_tables', 'fee_tiers', 'fee_table_checks', 'ml_fee_quotes', 'ml_shipping_quotes']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "membros acessam" on public.%I for all to authenticated
                    using (public.is_member()) with check (public.is_member())', t);
  end loop;
end $$;

-- =====================================================================
-- Valores iniciais (conferidos nas páginas oficiais em 02/12/2026)
-- =====================================================================
do $$
declare v_id uuid;
begin
  -- SHOPEE (CNPJ e CPF) — vigente desde 01/10/2026. Comissão já inclui a taxa de transação.
  insert into public.fee_tables (marketplace, variant, version, valid_from, last_checked_at, source_urls, is_estimate, notes, params, created_by)
  values ('shopee', 'padrao', 1, '2026-10-01', '2026-12-02',
          array['https://seller.shopee.com.br/edu/article/26839'], false,
          'Comissão já inclui a taxa de transação. Vale para vendedores CNPJ e CPF.',
          '{"cpf_high_volume_fee": 3.00, "cpf_high_volume_rule": "Vendedor CPF com mais de 450 pedidos em 90 dias"}'::jsonb,
          'carga inicial')
  returning id into v_id;
  insert into public.fee_tiers (fee_table_id, label, price_min, price_max, commission_pct, fixed_fee) values
    (v_id, 'Até R$ 79,99', 0, 79.99, 20, 4.50),
    (v_id, 'R$ 80,00 a R$ 99,99', 80.00, 99.99, 14, 16.00),
    (v_id, 'R$ 100,00 a R$ 199,99', 100.00, 199.99, 14, 20.00),
    (v_id, 'R$ 200,00 ou mais', 200.00, null, 14, 26.00);
  insert into public.fee_table_checks (fee_table_id, checked_at, checked_by, note)
  values (v_id, '2026-12-02', 'carga inicial', 'Conferido na página oficial');

  -- TIKTOK SHOP — vigente desde 15/07/2026 (sobre o preço após o desconto do vendedor)
  insert into public.fee_tables (marketplace, variant, version, valid_from, last_checked_at, source_urls, is_estimate, notes, params, created_by)
  values ('tiktok', 'padrao', 1, '2026-07-15', '2026-12-02',
          array['https://seller-br.tiktok.com/university/essay?knowledge_id=24428156307201',
                'https://seller-br.tiktok.com/university/essay?knowledge_id=5665577566734097'], false,
          'Calculada sobre o preço após o desconto do vendedor. Inclui o Programa de Taxa de Envio (inscrição automática): 6% por item, limitado a R$ 50,00 por item.',
          '{}'::jsonb, 'carga inicial')
  returning id into v_id;
  insert into public.fee_tiers (fee_table_id, label, price_min, price_max, commission_pct, fixed_fee, additional_pct, additional_cap, additional_label) values
    (v_id, 'Abaixo de R$ 50,00', 0, 49.99, 10, 4.00, 6, 50.00, 'Programa de Taxa de Envio'),
    (v_id, 'R$ 50,00 ou mais', 50.00, null, 6, 6.00, 6, 50.00, 'Programa de Taxa de Envio');
  insert into public.fee_table_checks (fee_table_id, checked_at, checked_by, note)
  values (v_id, '2026-12-02', 'carga inicial', 'Conferido na página oficial');

  -- MERCADO LIVRE — tabela manual SÓ como ESTIMATIVA (o sistema usa a API listing_prices quando configurada)
  insert into public.fee_tables (marketplace, variant, version, valid_from, last_checked_at, source_urls, is_estimate, notes, params, created_by)
  values ('mercadolivre', 'gold_special', 1, '2026-12-02', '2026-12-02',
          array['https://www.mercadolivre.com.br/landing/custos-de-venda', 'https://developers.mercadolivre.com.br/pt_br/comissao-por-vender'], true,
          'ESTIMATIVA — confirme no simulador do Mercado Livre. A comissão real varia por categoria; o sistema usa a API listing_prices quando configurada.',
          '{"free_shipping_min_price": 79.00}'::jsonb, 'carga inicial')
  returning id into v_id;
  insert into public.fee_tiers (fee_table_id, label, price_min, price_max, commission_pct, fixed_fee, additional_pct, additional_label) values
    (v_id, 'Abaixo de R$ 12,50', 0, 12.49, 12, 0, 50, 'Custo fixo (50% do preço)'),
    (v_id, 'R$ 12,50 a R$ 28,99', 12.50, 28.99, 12, 6.25, 0, null),
    (v_id, 'R$ 29,00 a R$ 49,99', 29.00, 49.99, 12, 6.50, 0, null),
    (v_id, 'R$ 50,00 a R$ 78,99', 50.00, 78.99, 12, 6.75, 0, null),
    (v_id, 'R$ 79,00 ou mais (frete grátis pago pelo vendedor)', 79.00, null, 12, 0, 0, null);

  insert into public.fee_tables (marketplace, variant, version, valid_from, last_checked_at, source_urls, is_estimate, notes, params, created_by)
  values ('mercadolivre', 'gold_pro', 1, '2026-12-02', '2026-12-02',
          array['https://www.mercadolivre.com.br/landing/custos-de-venda', 'https://developers.mercadolivre.com.br/pt_br/comissao-por-vender'], true,
          'ESTIMATIVA — confirme no simulador do Mercado Livre. A comissão real varia por categoria; o sistema usa a API listing_prices quando configurada.',
          '{"free_shipping_min_price": 79.00}'::jsonb, 'carga inicial')
  returning id into v_id;
  insert into public.fee_tiers (fee_table_id, label, price_min, price_max, commission_pct, fixed_fee, additional_pct, additional_label) values
    (v_id, 'Abaixo de R$ 12,50', 0, 12.49, 17, 0, 50, 'Custo fixo (50% do preço)'),
    (v_id, 'R$ 12,50 a R$ 28,99', 12.50, 28.99, 17, 6.25, 0, null),
    (v_id, 'R$ 29,00 a R$ 49,99', 29.00, 49.99, 17, 6.50, 0, null),
    (v_id, 'R$ 50,00 a R$ 78,99', 50.00, 78.99, 17, 6.75, 0, null),
    (v_id, 'R$ 79,00 ou mais (frete grátis pago pelo vendedor)', 79.00, null, 17, 0, 0, null);
end $$;
