-- =====================================================================
-- 0001 - Base: membros, configurações, custos fixos, insumos, produtos, kits
-- =====================================================================


-- ---------------------------------------------------------------------
-- Utilitários
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Membros autorizados (somente estes e-mails acessam os dados)
-- Cadastre os 2 usuários em Authentication > Users e depois:
--   insert into public.app_members (email) values ('voce@exemplo.com'), ('socio@exemplo.com');
-- ---------------------------------------------------------------------
create table public.app_members (
  email text primary key check (email = lower(email)),
  display_name text,
  created_at timestamptz not null default now()
);

create or replace function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_members m
    where m.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_member() from public;
grant execute on function public.is_member() to authenticated;

alter table public.app_members enable row level security;
create policy "membros leem membros" on public.app_members
  for select to authenticated using (public.is_member());

-- ---------------------------------------------------------------------
-- Configurações gerais (linha única, id = 1)
-- ---------------------------------------------------------------------
create table public.settings (
  id int primary key default 1 check (id = 1),

  -- imposto
  tax_mode text not null default 'percent' check (tax_mode in ('percent', 'mei_fixed')),
  tax_percent numeric(7,3) not null default 0 check (tax_percent >= 0 and tax_percent < 100),
  mei_monthly numeric(12,2) not null default 0 check (mei_monthly >= 0),

  -- rateio de custos fixos
  estimated_orders_month int not null default 100 check (estimated_orders_month > 0),

  -- precificação
  desired_margin_pct numeric(7,3) not null default 20 check (desired_margin_pct >= 0 and desired_margin_pct < 100),
  hourly_rate numeric(12,2) not null default 20 check (hourly_rate >= 0),
  returns_reserve_pct numeric(7,3) not null default 3 check (returns_reserve_pct >= 0 and returns_reserve_pct < 100),
  safety_margin_pct numeric(7,3) not null default 2 check (safety_margin_pct >= 0 and safety_margin_pct < 100),
  price_ending text not null default '90' check (price_ending in ('90', '99')),
  low_margin_kit_pct numeric(7,3) not null default 15 check (low_margin_kit_pct >= 0),

  -- conciliação
  diff_alert_abs numeric(10,2) not null default 0.10 check (diff_alert_abs >= 0),
  diff_alert_pct numeric(7,3) not null default 1 check (diff_alert_pct >= 0),
  fee_check_max_days int not null default 30 check (fee_check_max_days > 0),

  -- perfil do vendedor em cada marketplace (não são taxas, e sim a situação da loja)
  shopee_seller_type text not null default 'cnpj' check (shopee_seller_type in ('cnpj', 'cpf')),
  shopee_cpf_high_volume boolean not null default false,
  shopee_affiliate_pct numeric(7,3) not null default 0 check (shopee_affiliate_pct >= 0),
  tiktok_affiliate_pct numeric(7,3) not null default 0 check (tiktok_affiliate_pct >= 0),
  tiktok_zero_commission_start date,
  tiktok_zero_commission_end date,

  updated_at timestamptz not null default now(),
  check (tiktok_zero_commission_end is null or tiktok_zero_commission_start is null
         or tiktok_zero_commission_end >= tiktok_zero_commission_start)
);

insert into public.settings (id) values (1);

create trigger settings_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Custos fixos mensais (rateados por pedido)
-- ---------------------------------------------------------------------
create table public.fixed_costs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  monthly_amount numeric(12,2) not null default 0 check (monthly_amount >= 0),
  is_example boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- O que a gráfica fabrica (lista editável usada pelo assistente)
-- ---------------------------------------------------------------------
create table public.craft_capabilities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  notes text,
  created_at timestamptz not null default now()
);

insert into public.craft_capabilities (name) values
  ('Adesivo em vinil'),
  ('Adesivo em papel'),
  ('Recorte eletrônico (plotter de recorte)'),
  ('Laminação (brilho / fosca)'),
  ('Faixas'),
  ('Banners'),
  ('Lona'),
  ('Impressos em papel (cartões, flyers, tags)'),
  ('Etiquetas');

-- ---------------------------------------------------------------------
-- Insumos
-- ---------------------------------------------------------------------
create table public.supplies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('producao', 'embalagem')),
  unit text not null,
  price_paid numeric(12,2) not null default 0 check (price_paid >= 0),
  qty_purchased numeric(14,4) not null default 1 check (qty_purchased > 0),
  unit_cost numeric(14,6) generated always as (price_paid / qty_purchased) stored,
  stock numeric(14,4) not null default 0,
  min_stock numeric(14,4) not null default 0 check (min_stock >= 0),
  is_example boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger supplies_updated_at before update on public.supplies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Produtos e kits
-- ---------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text not null unique,
  description text,
  photo_url text,
  is_kit boolean not null default false,
  original_art boolean not null default true,

  category_shopee text,
  category_tiktok text,
  ml_category_id text,

  weight_g numeric(10,2) not null default 0 check (weight_g >= 0),
  pkg_length_cm numeric(8,2) not null default 0 check (pkg_length_cm >= 0),
  pkg_width_cm numeric(8,2) not null default 0 check (pkg_width_cm >= 0),
  pkg_height_cm numeric(8,2) not null default 0 check (pkg_height_cm >= 0),

  stock int not null default 0,
  min_stock int not null default 0 check (min_stock >= 0),

  production_minutes numeric(10,2) not null default 0 check (production_minutes >= 0),
  loss_pct numeric(7,3) not null default 0 check (loss_pct >= 0 and loss_pct < 100),

  -- Mercado Livre (parâmetros obrigatórios da consulta de custos)
  ml_listing_type text not null default 'gold_special' check (ml_listing_type in ('gold_special', 'gold_pro')),
  ml_logistic_type text not null default 'drop_off',
  ml_shipping_mode text not null default 'me2',
  ml_shipping_cost_manual numeric(12,2) not null default 0 check (ml_shipping_cost_manual >= 0),

  active boolean not null default true,
  is_example boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();

-- Ficha técnica: insumos por unidade (producao) e embalagem de envio (embalagem)
create table public.product_supplies (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  supply_id uuid not null references public.supplies(id) on delete restrict,
  role text not null check (role in ('producao', 'embalagem')),
  qty numeric(14,4) not null check (qty > 0),
  unique (product_id, supply_id, role)
);

create index product_supplies_product_idx on public.product_supplies(product_id);

-- Composição dos kits (um kit é um produto com is_kit = true)
create table public.kit_items (
  kit_id uuid not null references public.products(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  qty int not null check (qty > 0),
  primary key (kit_id, product_id),
  check (kit_id <> product_id)
);

-- ---------------------------------------------------------------------
-- RLS: apenas membros autorizados
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['settings', 'fixed_costs', 'craft_capabilities', 'supplies',
                           'products', 'product_supplies', 'kit_items']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "membros acessam" on public.%I for all to authenticated
                    using (public.is_member()) with check (public.is_member())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Fotos de produtos (bucket público para exibição; envio só por membros)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-photos', 'product-photos', true)
on conflict (id) do nothing;

create policy "membros enviam fotos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-photos' and public.is_member());

create policy "membros alteram fotos" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-photos' and public.is_member());

create policy "membros removem fotos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-photos' and public.is_member());
