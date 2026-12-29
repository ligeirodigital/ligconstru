-- PDV e caixa: venda, troco, estoque, sangria, fechamento, cancelamento, repetição de envio e isolamento.
-- Roda num banco limpo, após auth_stub + migrations. Qualquer falha interrompe com erro.
\set ON_ERROR_STOP on
create or replace function public.ok(p boolean, msg text) returns void language plpgsql as $$
begin if p is not true then raise exception 'FALHOU: %', msg; end if; raise notice 'ok: %', msg; end $$;
create or replace function public.fails(p_sql text, p_like text, msg text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like p_like then raise exception 'FALHOU: % (erro inesperado: %)', msg, sqlerrm; end if;
    raise notice 'ok: %', msg; return;
  end;
  raise exception 'FALHOU: % (não deu erro)', msg;
end $$;
create table public.who as select * from (values
  ('11111111-1111-1111-1111-111111111111'::uuid, 'dono'), ('22222222-2222-2222-2222-222222222222', 'outro'),
  ('33333333-3333-3333-3333-333333333333', 'caixa'), ('44444444-4444-4444-4444-444444444444', 'estoquista')) v(id, email);
create or replace function public.login(p text) returns void language sql as
$$ select set_config('request.jwt.claim.sub', (select id::text from public.who where email = p), false) $$;
insert into auth.users (id, email) select id, email from public.who;
grant select on public.who to authenticated;

set role authenticated;
select login('dono');
select ligconstru.create_tenant('Loja A') as t \gset
select id as st from ligconstru.stores \gset
select id as loc from ligconstru.stock_locations where name = 'Loja' \gset
insert into ligconstru.memberships (tenant_id, user_id, role) select :'t', id, email::ligconstru.member_role from public.who where email in ('caixa', 'estoquista');
select id as m2 from ligconstru.units where code = 'M2' \gset
select id as cx from ligconstru.units where code = 'CX' \gset
select id as un from ligconstru.units where code = 'UN' \gset
insert into ligconstru.products (tenant_id, sku, ean, name, base_unit_id, sale_price, cost_price) values (:'t', 'PISO', null, 'Porcelanato Ágata', :'m2', 59.90, 40) returning id as piso \gset
insert into ligconstru.products (tenant_id, sku, ean, name, base_unit_id, sale_price, cost_price) values (:'t', 'TOR', '7891', 'Torneira 50%', :'un', 100, 60) returning id as tor \gset
insert into ligconstru.product_units (tenant_id, product_id, unit_id, factor, ean) values (:'t', :'piso', :'cx', 2.16, '555');
insert into ligconstru.stock_movements (tenant_id, product_id, location_id, qty_base, kind) values (:'t', :'piso', :'loc', 216, 'entrada'), (:'t', :'tor', :'loc', 10, 'entrada');

select ok((select count(*) = 1 and bool_and(name like 'Porc%') from ligconstru.search_products(:'t', 'agata porc', :'loc')), 'busca sem acento e por partes');
select ok((select exact and exact_unit_id = :'cx' and stock = 216 from ligconstru.search_products(:'t', '555', :'loc')), 'código de barras da caixa');
select ok((select count(*) = 1 from ligconstru.search_products(:'t', '50%')), 'busca com % é literal');
select ok((select count(*) = 2 from ligconstru.search_products(:'t', '')), 'busca vazia lista produtos');

select login('caixa');
select ligconstru.open_cash(:'st', 100) as s \gset
select ok(ligconstru.open_cash(:'st', 50) = :'s', 'abrir duas vezes devolve o mesmo caixa');
\set k1 aaaaaaaa-0000-0000-0000-000000000001
-- 2 CX x 129,38 = 258,76 + 1 torneira com 10% = 90 -> 348,76 - 8,76 = 340
select format('[{"product_id":"%s","unit_id":"%s","qty":2},{"product_id":"%s","unit_id":"%s","qty":1,"discount_pct":10}]', :'piso', :'cx', :'tor', :'un') as items \gset
\set pay '[{"method":"dinheiro","amount":140,"received":150},{"method":"pix","amount":100},{"method":"credito","amount":100,"installments":3}]'
select ligconstru.finalize_sale(:'s', :'k1', :'loc', :'items', :'pay', null, 'Balcão', 8.76) as v1 \gset
select ok(ligconstru.finalize_sale(:'s', :'k1', :'loc', :'items', :'pay', null, 'Balcão', 8.76) = :'v1', 'envio repetido não duplica');
select ok((select count(*) = 1 and max(total) = 340 and max(number) = 1 from ligconstru.sales), 'total da venda');
select ok((select sum(qty_base) = 216 - 4.32 from ligconstru.stock_movements where product_id = :'piso'), 'estoque baixa na unidade base');
select ok(ligconstru.cash_expected(:'s') = 240, 'gaveta não conta troco, Pix nem cartão');
select fails(format('select ligconstru.finalize_sale(%L, gen_random_uuid(), %L, %L, %L)', :'s', :'loc', :'items', '[{"method":"pix","amount":1}]'), 'O pagamento%', 'pagamento que não fecha');
select fails(format('select ligconstru.finalize_sale(%L, gen_random_uuid(), %L, %L, %L)', :'s', :'loc', replace(:'items', '"qty":2', '"qty":2.5'), '[]'), '%fracionada%', 'caixa fracionada');
select fails(format('select ligconstru.finalize_sale(%L, gen_random_uuid(), %L, %L, %L)', :'s', :'loc', '[]', '[]'), 'Adicione%', 'venda sem item');
select fails(format('select ligconstru.finalize_sale(%L, gen_random_uuid(), %L, %L, %L, null, null, 9999)', :'s', :'loc', :'items', '[]'), 'O desconto%', 'desconto maior que os itens');
select fails(format('select ligconstru.finalize_sale(%L, gen_random_uuid(), %L, %L, %L)', :'s', :'loc', :'items', '[{"method":"dinheiro","amount":348.76,"received":100}]'), '%check%', 'dinheiro recebido menor que o valor');
select ligconstru.add_cash_movement(:'s', 'sangria', 40, 'Cofre', gen_random_uuid());
select ligconstru.add_cash_movement(:'s', 'suprimento', 10, null, gen_random_uuid());
select ok(ligconstru.cash_expected(:'s') = 210, 'sangria e suprimento');
select fails(format('select ligconstru.add_cash_movement(%L, ''sangria'', 999, null, gen_random_uuid())', :'s'), 'A sangria%', 'sangria maior que a gaveta');
select fails(format('select ligconstru.add_cash_movement(%L, ''estorno'', 1, null, gen_random_uuid())', :'s'), 'Tipo%', 'estorno manual proibido');
select fails(format('select ligconstru.cancel_sale(%L, ''x'')', :'v1'), 'Só o dono%', 'caixa não cancela venda');
select fails('insert into ligconstru.cash_movements (tenant_id, session_id, kind, amount, created_by) select tenant_id, id, ''suprimento'', 1, opened_by from ligconstru.cash_sessions', 'permission denied%', 'gravação direta bloqueada');
select fails('update ligconstru.sales set total = 1', 'permission denied%', 'alterar venda direto bloqueado');
select fails(format('select ligconstru.lock_cash_session(%L)', :'s'), 'permission denied%', 'função interna fechada');

-- orçamento vira venda com o preço combinado
insert into ligconstru.quotes (tenant_id, store_id, customer_name, freight, discount_total) values (:'t', :'st', 'Maria', 30, 5) returning id as q \gset
insert into ligconstru.quote_items (tenant_id, quote_id, product_id, description, unit_id, unit_code, factor, qty, unit_price) values (:'t', :'q', :'tor', 'Torneira', :'un', 'UN', 1, 2, 80);
select ligconstru.finalize_sale(:'s', gen_random_uuid(), :'loc', null, '[{"method":"dinheiro","amount":185}]', null, null, 0, :'q') as v2 \gset
select ok((select status = 'convertido' from ligconstru.quotes where id = :'q'), 'orçamento convertido');
select ok((select customer_name = 'Maria' and total = 185 and freight = 30 from ligconstru.sales where id = :'v2'), 'venda herda cliente, desconto e frete');
select fails(format('select ligconstru.finalize_sale(%L, gen_random_uuid(), %L, null, %L, null, null, 0, %L)', :'s', :'loc', '[{"method":"dinheiro","amount":185}]', :'q'), 'Este orçamento já%', 'orçamento não vende duas vezes');

-- gerente/dono cancela: dinheiro sai do caixa aberto da venda, estoque volta, orçamento reabre
select login('dono');
select fails(format('select ligconstru.finalize_sale(%L, gen_random_uuid(), %L, %L, %L)', :'s', :'loc', :'items', '[]'), 'Venda só no%', 'dono não vende no caixa de outro');
select fails(format('select ligconstru.cancel_sale(%L, '' '')', :'v2'), 'Informe o motivo%', 'motivo obrigatório');
select ligconstru.cancel_sale(:'v2', 'Cliente desistiu');
select ligconstru.cancel_sale(:'v2', 'Cliente desistiu');
select ok(ligconstru.cash_expected(:'s') = 210, 'estorno sai uma vez só');
select ok((select sum(qty_base) = 9 from ligconstru.stock_movements where product_id = :'tor'), 'estoque devolvido');
select ok((select status = 'aprovado' from ligconstru.quotes where id = :'q'), 'orçamento liberado');

select ok((select (r->>'expected')::numeric = 210 and (r->>'cash_sales')::numeric = 325 and (r->'by_method'->>'dinheiro')::numeric = 140
  and (r->'by_method'->>'pix')::numeric = 100 and (r->'movements'->>'estorno')::numeric = 185 and (r->>'sales_total')::numeric = 340
  and (r->>'cancelled_count')::int = 1 from ligconstru.cash_summary(:'s') r), 'resumo do caixa');

select login('caixa');
select ligconstru.close_cash(:'s', 205, 'faltou 5');
select ok((select expected_cash = 210 and difference = -5 from ligconstru.cash_sessions where id = :'s'), 'fechamento com diferença');
select fails(format('select ligconstru.add_cash_movement(%L, ''suprimento'', 1, null, gen_random_uuid())', :'s'), 'Este caixa já%', 'caixa fechado não mexe');

-- cancelar venda de caixa fechado usa o caixa de quem cancela e não muda o fechado
select login('dono');
select fails(format('select ligconstru.cancel_sale(%L, ''erro'')', :'v1'), 'O caixa desta venda%', 'precisa de caixa aberto para devolver');
select ligconstru.open_cash(:'st', 200) as s2 \gset
select ligconstru.cancel_sale(:'v1', 'erro');
select ok(ligconstru.cash_expected(:'s2') = 60 and ligconstru.cash_expected(:'s') = 210, 'caixa fechado não muda');

select login('estoquista');
select ok((select count(*) = 0 from ligconstru.sales), 'estoquista não vê vendas');
select fails(format('select ligconstru.open_cash(%L, 0)', :'st'), 'Sem permissão%', 'estoquista não abre caixa');
select login('outro');
select ligconstru.create_tenant('Loja B');
select ok((select count(*) = 0 from ligconstru.sales) and (select count(*) = 0 from ligconstru.cash_sessions) and (select count(*) = 0 from ligconstru.sale_payments), 'outra empresa não vê nada');
select ok((select count(*) = 0 from ligconstru.search_products(:'t', '')), 'outra empresa não busca produtos');
select fails(format('select ligconstru.close_cash(%L, 0)', :'s2'), 'Caixa não encontrado%', 'outra empresa não fecha caixa');
select fails(format('select ligconstru.cancel_sale(%L, ''x'')', :'v1'), 'Só o dono%', 'outra empresa não cancela');
reset role;
set role anon;
select fails('select count(*) from ligconstru.sales', 'permission denied%', 'anônimo não lê vendas');
select fails('select ligconstru.open_cash(gen_random_uuid(), 0)', 'permission denied%', 'anônimo não abre caixa');
reset role;
delete from ligconstru.tenants where id = :'t';
select ok((select count(*) = 0 from ligconstru.sales), 'empresa apagada em cascata');
