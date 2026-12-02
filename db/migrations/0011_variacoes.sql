-- =====================================================================
-- 0011 - Onde vende, produto personalizado e variações (quantidade × tamanho)
-- =====================================================================

alter table public.products
  -- marketplaces onde o produto é vendido
  add column marketplaces text[] not null default '{shopee,mercadolivre,tiktok}'
    check (marketplaces <@ array['shopee', 'mercadolivre', 'tiktok']::text[] and cardinality(marketplaces) > 0),
  -- personalizado: o cliente manda a arte e a loja imprime
  add column is_custom boolean not null default false,
  -- 'unidade': ficha técnica de 1 unidade | 'folha': ficha técnica de 1 folha (adesivos por quantidade e tamanho)
  add column cost_basis text not null default 'unidade' check (cost_basis in ('unidade', 'folha')),
  add column sheet_width_cm numeric(6,2) not null default 19 check (sheet_width_cm > 0),
  add column sheet_height_cm numeric(6,2) not null default 27 check (sheet_height_cm > 0),
  add column sheet_gap_mm numeric(6,2) not null default 3 check (sheet_gap_mm >= 0),
  -- minutos de preparo por pedido (arte do cliente, montar a folha, recortar)
  add column setup_minutes numeric(8,2) not null default 0 check (setup_minutes >= 0);

-- Valores das variações: quantidade (ex.: 50, 100) e tamanho (ex.: 3x3 cm)
create table public.product_variation_values (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  axis text not null check (axis in ('quantidade', 'tamanho')),
  qty int check (qty is null or qty > 0),
  width_cm numeric(6,2) check (width_cm is null or width_cm > 0),
  height_cm numeric(6,2) check (height_cm is null or height_cm > 0),
  position int not null default 0,
  check ((axis = 'quantidade' and qty is not null) or (axis = 'tamanho' and width_cm is not null and height_cm is not null))
);

create index product_variation_values_product_idx on public.product_variation_values (product_id, axis, position);
