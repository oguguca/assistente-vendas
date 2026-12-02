-- =====================================================================
-- 0005 - Pedidos, itens, movimentação de estoque
-- =====================================================================

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  marketplace text not null check (marketplace in ('shopee', 'tiktok', 'mercadolivre')),
  external_id text not null,
  order_date timestamptz not null,
  status text not null default 'a_produzir'
    check (status in ('a_produzir', 'produzido', 'enviado', 'entregue', 'devolvido', 'cancelado')),
  buyer_name text,

  -- valores da venda (preço após desconto do vendedor)
  items_total numeric(12,2) not null default 0,
  seller_discount numeric(12,2) not null default 0,

  -- taxas REAIS cobradas pelo marketplace (API ou relatório)
  fee_actual numeric(12,2),
  fee_actual_detail jsonb,
  shipping_seller_actual numeric(12,2),
  net_received numeric(12,2),

  -- taxas PREVISTAS pelo motor do sistema (preenchidas pela conciliação)
  fee_expected numeric(12,2),
  fee_expected_detail jsonb,
  shipping_seller_expected numeric(12,2),
  fee_table_id uuid references public.fee_tables(id) on delete set null,
  fee_diff numeric(12,2),
  fee_flagged boolean not null default false,
  fee_reviewed boolean not null default false,

  -- custos e lucro (fotografia no momento da conciliação)
  cost_snapshot jsonb,
  profit_expected numeric(12,2),
  profit_actual numeric(12,2),

  source text not null default 'manual' check (source in ('api', 'import', 'manual')),
  raw jsonb,
  notes text,

  stock_produced boolean not null default false,
  stock_shipped boolean not null default false,

  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (marketplace, external_id)
);

create index orders_date_idx on public.orders (order_date desc);
create index orders_status_idx on public.orders (status);
create index orders_flagged_idx on public.orders (fee_flagged) where fee_flagged;

create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  external_item_id text,
  sku text,
  title text,
  qty int not null default 1 check (qty > 0),
  unit_price numeric(12,2) not null default 0
);

create index order_items_order_idx on public.order_items (order_id);
create index order_items_product_idx on public.order_items (product_id);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  supply_id uuid references public.supplies(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  qty_delta numeric(14,4) not null,
  reason text not null,
  order_id uuid references public.orders(id) on delete set null,
  created_by text,
  check ((supply_id is null) <> (product_id is null))
);

create index stock_movements_created_idx on public.stock_movements (created_at desc);

do $$
declare t text;
begin
  foreach t in array array['orders', 'order_items', 'stock_movements']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "membros acessam" on public.%I for all to authenticated
                    using (public.is_member()) with check (public.is_member())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Estoque
-- ---------------------------------------------------------------------

-- Produção de N unidades de um produto (não kit): consome insumos de produção e soma ao estoque.
create or replace function public._produce(p_product_id uuid, p_qty numeric, p_reason text, p_order uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare r record;
begin
  for r in
    select ps.supply_id, ps.qty from public.product_supplies ps
    where ps.product_id = p_product_id and ps.role = 'producao'
  loop
    update public.supplies set stock = stock - r.qty * p_qty where id = r.supply_id;
    insert into public.stock_movements (supply_id, qty_delta, reason, order_id, created_by)
    values (r.supply_id, -r.qty * p_qty, p_reason, p_order, auth.jwt() ->> 'email');
  end loop;
  update public.products set stock = stock + p_qty where id = p_product_id;
  insert into public.stock_movements (product_id, qty_delta, reason, order_id, created_by)
  values (p_product_id, p_qty, p_reason, p_order, auth.jwt() ->> 'email');
end;
$$;

-- Registrar produção manual (estoque adiantado).
create or replace function public.produce_stock(p_product_id uuid, p_qty int)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare v_kit boolean;
begin
  if not public.is_member() then raise exception 'Acesso negado'; end if;
  if p_qty <= 0 then raise exception 'Quantidade deve ser maior que zero'; end if;
  select is_kit into v_kit from public.products where id = p_product_id;
  if not found then raise exception 'Produto não encontrado'; end if;
  if v_kit then raise exception 'Registre a produção das cartelas/itens do kit, não do kit.'; end if;
  perform public._produce(p_product_id, p_qty, 'Produção registrada', null);
end;
$$;

grant execute on function public.produce_stock(uuid, int) to authenticated;

-- Aplica a baixa de estoque conforme o status do pedido.
--  produzido: consome insumos de produção dos itens (kits: dos componentes + extras do kit) e soma ao estoque dos produtos.
--  enviado / entregue: baixa o estoque dos produtos vendidos e consome a embalagem de envio.
-- Cada etapa é aplicada uma única vez (stock_produced / stock_shipped).
create or replace function public.set_order_status(p_order_id uuid, p_status text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  it record;
  comp record;
  pk record;
  v_is_kit boolean;
begin
  if not public.is_member() then raise exception 'Acesso negado'; end if;
  if p_status not in ('a_produzir', 'produzido', 'enviado', 'entregue', 'devolvido', 'cancelado') then
    raise exception 'Status inválido';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pedido não encontrado'; end if;

  -- Produção
  if p_status = 'produzido' and not v_order.stock_produced then
    for it in select product_id, qty from public.order_items where order_id = p_order_id and product_id is not null loop
      select is_kit into v_is_kit from public.products where id = it.product_id;
      if v_is_kit then
        for comp in select product_id, qty from public.kit_items where kit_id = it.product_id loop
          perform public._produce(comp.product_id, comp.qty * it.qty, 'Produção do pedido', p_order_id);
        end loop;
        -- insumos extras do próprio kit
        for pk in select supply_id, qty from public.product_supplies where product_id = it.product_id and role = 'producao' loop
          update public.supplies set stock = stock - pk.qty * it.qty where id = pk.supply_id;
          insert into public.stock_movements (supply_id, qty_delta, reason, order_id, created_by)
          values (pk.supply_id, -pk.qty * it.qty, 'Produção do pedido (kit)', p_order_id, auth.jwt() ->> 'email');
        end loop;
      else
        perform public._produce(it.product_id, it.qty, 'Produção do pedido', p_order_id);
      end if;
    end loop;
    update public.orders set stock_produced = true where id = p_order_id;
  end if;

  -- Envio
  if p_status in ('enviado', 'entregue') and not v_order.stock_shipped then
    for it in select product_id, qty from public.order_items where order_id = p_order_id and product_id is not null loop
      select is_kit into v_is_kit from public.products where id = it.product_id;
      if v_is_kit then
        for comp in select product_id, qty from public.kit_items where kit_id = it.product_id loop
          update public.products set stock = stock - comp.qty * it.qty where id = comp.product_id;
          insert into public.stock_movements (product_id, qty_delta, reason, order_id, created_by)
          values (comp.product_id, -comp.qty * it.qty, 'Envio do pedido (kit)', p_order_id, auth.jwt() ->> 'email');
        end loop;
      else
        update public.products set stock = stock - it.qty where id = it.product_id;
        insert into public.stock_movements (product_id, qty_delta, reason, order_id, created_by)
        values (it.product_id, -it.qty, 'Envio do pedido', p_order_id, auth.jwt() ->> 'email');
      end if;
      -- embalagem de envio do item vendido (kit = embalagem única do kit)
      for pk in select supply_id, qty from public.product_supplies where product_id = it.product_id and role = 'embalagem' loop
        update public.supplies set stock = stock - pk.qty * it.qty where id = pk.supply_id;
        insert into public.stock_movements (supply_id, qty_delta, reason, order_id, created_by)
        values (pk.supply_id, -pk.qty * it.qty, 'Embalagem do pedido', p_order_id, auth.jwt() ->> 'email');
      end loop;
    end loop;
    update public.orders set stock_shipped = true where id = p_order_id;
  end if;

  update public.orders set status = p_status where id = p_order_id;
end;
$$;

grant execute on function public.set_order_status(uuid, text) to authenticated;
revoke all on function public._produce(uuid, numeric, text, uuid) from public;
grant execute on function public._produce(uuid, numeric, text, uuid) to authenticated;
