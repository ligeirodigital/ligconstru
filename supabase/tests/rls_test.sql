-- Teste de isolamento: duas empresas, dois usuários. Roda após as migrations + auth_stub.
\set ON_ERROR_STOP on
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'a@teste'),
  ('22222222-2222-2222-2222-222222222222', 'b@teste'),
  ('33333333-3333-3333-3333-333333333333', 'vendedor@teste');

set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select ligconstru.create_tenant('Loja A', '11222333000181') as tenant_a \gset
select set_config('my.ta', :'tenant_a', false);
insert into ligconstru.memberships (tenant_id, user_id, role) values (:'tenant_a', '33333333-3333-3333-3333-333333333333', 'vendedor');
insert into ligconstru.products (tenant_id, sku, name, base_unit_id, sale_price, loss_pct)
  values (:'tenant_a', 'PISO01', 'Porcelanato 60x60', (select id from ligconstru.units where code = 'M2' and tenant_id is null), 59.90, 10)
  returning id as piso \gset
insert into ligconstru.product_units (tenant_id, product_id, unit_id, factor)
  values (:'tenant_a', :'piso', (select id from ligconstru.units where code = 'CX' and tenant_id is null), 2.16);
select count(*) = 2 as base_unit_criada from ligconstru.product_units where product_id = :'piso';
select id as loc_loja from ligconstru.stock_locations where tenant_id = :'tenant_a' and name = 'Loja' \gset
select id as loc_dep from ligconstru.stock_locations where tenant_id = :'tenant_a' and name = 'Depósito' \gset
insert into ligconstru.stock_movements (tenant_id, product_id, location_id, qty_base, kind) values (:'tenant_a', :'piso', :'loc_dep', 216, 'entrada');
select ligconstru.transfer_stock(:'piso', :'loc_dep', :'loc_loja', 21.6);
select location_id = :'loc_loja' as loja, qty_base from ligconstru.stock_balances where product_id = :'piso' order by 1;
insert into ligconstru.customers (tenant_id, name) values (:'tenant_a', 'João Pedreiro') returning id as cli \gset
insert into ligconstru.quotes (tenant_id, store_id, customer_id) values (:'tenant_a', (select id from ligconstru.stores where tenant_id = :'tenant_a'), :'cli') returning id as q1, number \gset
insert into ligconstru.quotes (tenant_id, store_id, customer_name) values (:'tenant_a', (select id from ligconstru.stores where tenant_id = :'tenant_a'), 'Balcão') returning number as n2 \gset
select :n2 = 2 as numeracao_sequencial;
insert into ligconstru.quote_items (tenant_id, quote_id, product_id, description, unit_id, unit_code, factor, qty, unit_price)
  values (:'tenant_a', :'q1', :'piso', 'Porcelanato 60x60', (select id from ligconstru.units where code = 'CX' and tenant_id is null), 'CX', 2.16, 17, 129.38);
select items_total, grand_total from ligconstru.quote_totals where quote_id = :'q1';

-- Usuário B não enxerga nada da empresa A
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select ligconstru.create_tenant('Loja B') as tenant_b \gset
select (select count(*) from ligconstru.products) = 0 as b_nao_ve_produtos_de_a,
       (select count(*) from ligconstru.quotes) = 0 as b_nao_ve_orcamentos_de_a,
       (select count(*) from ligconstru.stock_balances) = 0 as b_nao_ve_estoque_de_a,
       (select count(*) from ligconstru.tenants) = 1 as b_ve_so_sua_empresa;
-- B tenta gravar na empresa A
do $$ begin
  begin
    insert into ligconstru.products (tenant_id, sku, name, base_unit_id) values (current_setting('my.ta')::uuid, 'X', 'X', (select id from ligconstru.units where code='UN' and tenant_id is null));
    raise exception 'FALHOU: B inseriu produto em A';
  exception when insufficient_privilege then raise notice 'ok: B bloqueado em A';
  end;
end $$;

-- Vendedor de A cria orçamento mas não cadastra produto
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
select count(*) = 1 as vendedor_ve_produto from ligconstru.products;
do $$ begin
  begin
    insert into ligconstru.products (tenant_id, sku, name, base_unit_id) values (current_setting('my.ta')::uuid, 'Y', 'Y', (select id from ligconstru.units where code='UN' and tenant_id is null));
    raise exception 'FALHOU: vendedor cadastrou produto';
  exception when insufficient_privilege then raise notice 'ok: vendedor não cadastra produto';
  end;
end $$;
insert into ligconstru.quotes (tenant_id, store_id, customer_name) values (:'tenant_a', (select id from ligconstru.stores where tenant_id = :'tenant_a'), 'Cliente do vendedor') returning number;
reset role;

-- Link público: anônimo lê e aprova só com o token; não lê tabelas nem chama funções internas
select share_token as tok from ligconstru.quotes where number = 1 \gset
set role anon;
select (ligconstru.get_public_quote(:'tok'))->>'number' = '1' as anon_le_orcamento_pelo_token;
select ligconstru.approve_public_quote('token-errado-token-errado-xx') = false as token_errado_recusado;
do $$ begin
  begin perform count(*) from ligconstru.quotes; raise exception 'FALHOU: anon leu quotes';
  exception when insufficient_privilege then raise notice 'ok: anon não lê tabelas'; end;
  begin perform ligconstru.create_tenant('x'); raise exception 'FALHOU: anon criou empresa';
  exception when insufficient_privilege then raise notice 'ok: anon não chama create_tenant'; end;
end $$;
reset role;

-- Equipe: dono adiciona por e-mail, vendedor não; último dono não sai
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
set role authenticated;
select ligconstru.add_member(:'tenant_a', 'B@TESTE', 'gerente') = 'ok' as dono_adiciona_por_email;
select ligconstru.add_member(:'tenant_a', 'ninguem@teste', 'vendedor') = 'nao_encontrado' as email_inexistente;
select count(*) = 3 as lista_tres_membros from ligconstru.list_members(:'tenant_a');
do $$ begin
  begin delete from ligconstru.memberships where user_id = '11111111-1111-1111-1111-111111111111'; raise exception 'FALHOU: último dono removido';
  exception when raise_exception then if sqlerrm like 'FALHOU%' then raise; end if; raise notice 'ok: último dono protegido'; end;
end $$;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
do $$ begin
  begin perform ligconstru.add_member(current_setting('my.ta')::uuid, 'b@teste', 'dono'); raise exception 'FALHOU: vendedor adicionou';
  exception when raise_exception then if sqlerrm like 'FALHOU%' then raise; end if; raise notice 'ok: vendedor não adiciona usuário'; end;
end $$;
select count(*) = 0 as outra_empresa_nao_lista from ligconstru.list_members((select id from ligconstru.tenants where name = 'Loja B'));
reset role;
delete from ligconstru.tenants where name = 'Loja B';
select count(*) = 0 as empresa_apagada_em_cascata from ligconstru.memberships m where not exists (select 1 from ligconstru.tenants t where t.id = m.tenant_id);
