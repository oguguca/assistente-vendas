-- =====================================================================
-- 0010 - Foto dos insumos (guardada no próprio banco)
-- =====================================================================

alter table public.supplies add column photo_url text;

create table public.supply_photos (
  supply_id uuid primary key references public.supplies(id) on delete cascade,
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  data_base64 text not null,
  updated_at timestamptz not null default now()
);
