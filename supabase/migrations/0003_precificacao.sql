-- =====================================================================
-- 0003 - Anúncios por marketplace (preço praticado e vínculo de SKU)
-- =====================================================================

create table public.product_listings (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  marketplace text not null check (marketplace in ('shopee', 'tiktok', 'mercadolivre')),
  -- Preço anunciado hoje (opcional): usado para mostrar o lucro real do anúncio.
  listed_price numeric(12,2) check (listed_price is null or listed_price > 0),
  -- Identificadores no marketplace, para ligar pedidos importados ao produto.
  external_item_id text,
  external_sku text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, marketplace)
);

create index product_listings_item_idx on public.product_listings (marketplace, external_item_id);
create index product_listings_sku_idx on public.product_listings (marketplace, external_sku);

create trigger product_listings_updated_at before update on public.product_listings
  for each row execute function public.set_updated_at();

alter table public.product_listings enable row level security;
create policy "membros acessam" on public.product_listings for all to authenticated
  using (public.is_member()) with check (public.is_member());
