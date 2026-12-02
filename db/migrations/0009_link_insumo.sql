-- =====================================================================
-- 0009 - Link de compra do insumo e data do último preço
-- =====================================================================

alter table public.supplies
  add column purchase_url text check (purchase_url is null or purchase_url ~* '^https?://'),
  add column price_updated_at timestamptz not null default now();

-- Atualiza a data sempre que o preço ou a quantidade da compra mudar.
create or replace function public.touch_supply_price()
returns trigger
language plpgsql
as $$
begin
  if new.price_paid is distinct from old.price_paid or new.qty_purchased is distinct from old.qty_purchased then
    new.price_updated_at = now();
  end if;
  return new;
end;
$$;

create trigger supplies_price_touch before update on public.supplies
  for each row execute function public.touch_supply_price();
