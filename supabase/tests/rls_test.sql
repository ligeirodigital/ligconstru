-- Teste de isolamento: duas empresas, dois usuários. Roda após as migrations + auth_stub.
\set ON_ERROR_STOP on
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@teste'),
  ('22222222-2222-2222-2222-222222222222', 'b@teste'),
  ('33333333-3333-3333-3333-333333333333', 'vendedor@teste');

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select public.create_tenant('Loja A', '11222333000181') as tenant_a \gset
select set_config('my.ta', :'tenant_a', false);
insert into public.memberships (tenant_id, user_id, role) values (:'tenant_a', '33333333-3333-3333-3333-333333333333', 'vendedor');
insert into public.products (tenant_id, sku, name, base_unit_id, sale_price, loss_pct)
  values (:'tenant_a', 'PISO01', 'Porcelanato 60x60', (select id from public.units where code = 'M2' and tenant_id is null), 59.90, 10)
  returning id as piso \gset
insert into public.product_units (tenant_id, product_id, unit_id, factor)
  values (:'tenant_a', :'piso', (select id from public.units where code = 'CX' and tenant_id is null), 2.16);
select count(*) = 2 as base_unit_criada from public.product_units where product_id = :'piso';
select id as loc_loja from public.stock_locations where tenant_id = :'tenant_a' and name = 'Loja' \gset
select id as loc_dep from public.stock_locations where tenant_id = :'tenant_a' and name = 'Depósito' \gset
insert into public.stock_movements (tenant_id, product_id, location_id, qty_base, kind) values (:'tenant_a', :'piso', :'loc_dep', 216, 'entrada');
select public.transfer_stock(:'piso', :'loc_dep', :'loc_loja', 21.6);
select location_id = :'loc_loja' as loja, qty_base from public.stock_balances where product_id = :'piso' order by 1;
insert into public.customers (tenant_id, name) values (:'tenant_a', 'João Pedreiro') returning id as cli \gset
insert into public.quotes (tenant_id, store_id, customer_id) values (:'tenant_a', (select id from public.stores where tenant_id = :'tenant_a'), :'cli') returning id as q1, number \gset
insert into public.quotes (tenant_id, store_id, customer_name) values (:'tenant_a', (select id from public.stores where tenant_id = :'tenant_a'), 'Balcão') returning number as n2 \gset
select :n2 = 2 as numeracao_sequencial;
insert into public.quote_items (tenant_id, quote_id, product_id, description, unit_id, unit_code, factor, qty, unit_price)
  values (:'tenant_a', :'q1', :'piso', 'Porcelanato 60x60', (select id from public.units where code = 'CX' and tenant_id is null), 'CX', 2.16, 17, 129.38);
select items_total, grand_total from public.quote_totals where quote_id = :'q1';

-- Usuário B não enxerga nada da empresa A
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select public.create_tenant('Loja B') as tenant_b \gset
select (select count(*) from public.products) = 0 as b_nao_ve_produtos_de_a,
       (select count(*) from public.quotes) = 0 as b_nao_ve_orcamentos_de_a,
       (select count(*) from public.stock_balances) = 0 as b_nao_ve_estoque_de_a,
       (select count(*) from public.tenants) = 1 as b_ve_so_sua_empresa;
-- B tenta gravar na empresa A
do $$ begin
  begin
    insert into public.products (tenant_id, sku, name, base_unit_id) values (current_setting('my.ta')::uuid, 'X', 'X', (select id from public.units where code='UN' and tenant_id is null));
    raise exception 'FALHOU: B inseriu produto em A';
  exception when insufficient_privilege then raise notice 'ok: B bloqueado em A';
  end;
end $$;

-- Vendedor de A cria orçamento mas não cadastra produto
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
select count(*) = 1 as vendedor_ve_produto from public.products;
do $$ begin
  begin
    insert into public.products (tenant_id, sku, name, base_unit_id) values (current_setting('my.ta')::uuid, 'Y', 'Y', (select id from public.units where code='UN' and tenant_id is null));
    raise exception 'FALHOU: vendedor cadastrou produto';
  exception when insufficient_privilege then raise notice 'ok: vendedor não cadastra produto';
  end;
end $$;
insert into public.quotes (tenant_id, store_id, customer_name) values (:'tenant_a', (select id from public.stores where tenant_id = :'tenant_a'), 'Cliente do vendedor') returning number;
reset role;
