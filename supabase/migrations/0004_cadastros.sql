-- =====================================================================
-- 0004 - Funções de cadastro (operações atômicas)
-- =====================================================================

-- Nova compra de insumo: atualiza o custo pela última compra e soma ao estoque.
create or replace function public.register_supply_purchase(p_supply_id uuid, p_price numeric, p_qty numeric)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.is_member() then raise exception 'Acesso negado'; end if;
  if p_qty <= 0 then raise exception 'Quantidade deve ser maior que zero'; end if;
  if p_price < 0 then raise exception 'Valor pago inválido'; end if;
  update public.supplies
     set price_paid = p_price,
         qty_purchased = p_qty,
         stock = stock + p_qty,
         is_example = false
   where id = p_supply_id;
  if not found then raise exception 'Insumo não encontrado'; end if;
end;
$$;

grant execute on function public.register_supply_purchase(uuid, numeric, numeric) to authenticated;

-- Substitui a ficha técnica e os itens de kit de um produto de uma vez.
-- p_supplies: [{supply_id, role, qty}]   p_kit_items: [{product_id, qty}]
create or replace function public.save_product_composition(p_product_id uuid, p_supplies jsonb, p_kit_items jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_is_kit boolean;
begin
  if not public.is_member() then raise exception 'Acesso negado'; end if;
  select is_kit into v_is_kit from public.products where id = p_product_id;
  if not found then raise exception 'Produto não encontrado'; end if;

  delete from public.product_supplies where product_id = p_product_id;
  insert into public.product_supplies (product_id, supply_id, role, qty)
  select p_product_id, (x ->> 'supply_id')::uuid, x ->> 'role', sum((x ->> 'qty')::numeric)
  from jsonb_array_elements(coalesce(p_supplies, '[]'::jsonb)) x
  where (x ->> 'qty')::numeric > 0
  group by (x ->> 'supply_id')::uuid, x ->> 'role';

  delete from public.kit_items where kit_id = p_product_id;
  if v_is_kit then
    insert into public.kit_items (kit_id, product_id, qty)
    select p_product_id, (x ->> 'product_id')::uuid, sum((x ->> 'qty')::int)
    from jsonb_array_elements(coalesce(p_kit_items, '[]'::jsonb)) x
    where (x ->> 'qty')::int > 0
    group by (x ->> 'product_id')::uuid;

    if exists (
      select 1 from public.kit_items k join public.products p on p.id = k.product_id
      where k.kit_id = p_product_id and p.is_kit
    ) then
      raise exception 'Um kit não pode conter outro kit.';
    end if;
  end if;
end;
$$;

grant execute on function public.save_product_composition(uuid, jsonb, jsonb) to authenticated;
