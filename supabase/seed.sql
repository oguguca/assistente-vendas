-- =====================================================================
-- Dados de exemplo (opcional). Preços marcados como "exemplo":
-- substitua pelos valores reais das suas notas de compra.
-- =====================================================================

insert into public.supplies (id, name, kind, unit, price_paid, qty_purchased, stock, min_stock, is_example, notes) values
  ('00000000-0000-4000-a000-000000000101', 'Papel adesivo vinil branco A4', 'producao', 'folha', 59.90, 20, 20, 5, true, 'Exemplo: pacote com 20 folhas'),
  ('00000000-0000-4000-a000-000000000102', 'Tinta para impressora', 'producao', 'ml', 80.00, 280, 280, 60, true, 'Exemplo: 4 frascos de 70 ml'),
  ('00000000-0000-4000-a000-000000000103', 'Laminação adesiva transparente A4', 'producao', 'folha', 39.90, 20, 20, 5, true, 'Exemplo: pacote com 20 folhas'),
  ('00000000-0000-4000-a000-000000000201', 'Envelope de segurança 19x25 cm', 'embalagem', 'un', 35.00, 100, 100, 20, true, 'Exemplo: pacote com 100'),
  ('00000000-0000-4000-a000-000000000202', 'Papelão rígido A5 (proteção)', 'embalagem', 'un', 25.00, 100, 100, 20, true, 'Exemplo'),
  ('00000000-0000-4000-a000-000000000203', 'Etiqueta térmica 10x15 cm', 'embalagem', 'un', 39.90, 500, 500, 50, true, 'Exemplo: rolo com 500'),
  ('00000000-0000-4000-a000-000000000204', 'Saco plástico com aba adesiva', 'embalagem', 'un', 12.00, 100, 100, 20, true, 'Exemplo: pacote com 100'),
  ('00000000-0000-4000-a000-000000000205', 'Plástico bolha', 'embalagem', 'm', 30.00, 50, 50, 10, true, 'Exemplo: rolo de 50 m'),
  ('00000000-0000-4000-a000-000000000206', 'Fita adesiva transparente', 'embalagem', 'm', 8.00, 100, 100, 20, true, 'Exemplo: rolo de 100 m'),
  ('00000000-0000-4000-a000-000000000207', 'Caixa de papelão 16x11x6 cm', 'embalagem', 'un', 45.00, 25, 25, 5, true, 'Exemplo: pacote com 25')
on conflict (id) do nothing;

insert into public.products (id, name, sku, description, is_kit, original_art,
  weight_g, pkg_length_cm, pkg_width_cm, pkg_height_cm, stock, min_stock,
  production_minutes, loss_pct, ml_listing_type, ml_logistic_type, ml_shipping_mode, is_example) values
  ('00000000-0000-4000-a000-000000000301', 'Cartela de adesivos A5 vinil laminado', 'CART-A5-VL',
   'Cartela A5 com adesivos em vinil branco, laminação transparente e recorte individual. Arte própria.',
   false, true, 40, 25, 19, 1, 0, 0, 5, 8, 'gold_special', 'drop_off', 'me2', true),
  ('00000000-0000-4000-a000-000000000302', 'Kit 3 cartelas de adesivos A5 vinil laminado', 'KIT3-CART-A5-VL',
   'Kit com 3 cartelas A5 de adesivos em vinil laminado, enviadas juntas em uma única embalagem. Arte própria.',
   true, true, 80, 25, 19, 2, 0, 0, 1, 0, 'gold_special', 'drop_off', 'me2', true)
on conflict (id) do nothing;

insert into public.product_supplies (product_id, supply_id, role, qty) values
  -- cartela A5 = meia folha A4
  ('00000000-0000-4000-a000-000000000301', '00000000-0000-4000-a000-000000000101', 'producao', 0.5),
  ('00000000-0000-4000-a000-000000000301', '00000000-0000-4000-a000-000000000102', 'producao', 0.4),
  ('00000000-0000-4000-a000-000000000301', '00000000-0000-4000-a000-000000000103', 'producao', 0.5),
  ('00000000-0000-4000-a000-000000000301', '00000000-0000-4000-a000-000000000204', 'producao', 1),
  -- embalagem de envio da cartela avulsa
  ('00000000-0000-4000-a000-000000000301', '00000000-0000-4000-a000-000000000201', 'embalagem', 1),
  ('00000000-0000-4000-a000-000000000301', '00000000-0000-4000-a000-000000000202', 'embalagem', 1),
  ('00000000-0000-4000-a000-000000000301', '00000000-0000-4000-a000-000000000203', 'embalagem', 1),
  -- embalagem ÚNICA do kit
  ('00000000-0000-4000-a000-000000000302', '00000000-0000-4000-a000-000000000201', 'embalagem', 1),
  ('00000000-0000-4000-a000-000000000302', '00000000-0000-4000-a000-000000000202', 'embalagem', 1),
  ('00000000-0000-4000-a000-000000000302', '00000000-0000-4000-a000-000000000203', 'embalagem', 1)
on conflict do nothing;

insert into public.kit_items (kit_id, product_id, qty) values
  ('00000000-0000-4000-a000-000000000302', '00000000-0000-4000-a000-000000000301', 3)
on conflict do nothing;

insert into public.fixed_costs (name, monthly_amount, is_example) values
  ('Internet (parte usada pela loja) — exemplo', 50.00, true),
  ('Energia (parte usada pela loja) — exemplo', 40.00, true);
