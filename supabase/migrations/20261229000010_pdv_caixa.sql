-- PDV e controle de caixa: sessões de caixa, sangria/suprimento, vendas de balcão e pagamentos.
-- As tabelas são só de leitura pela API. Toda gravação passa pelas funções abaixo, que conferem
-- papel, preço, estoque e pagamento numa transação só.

alter table ligconstru.stores
  add column if not exists pix_key text,
  add column if not exists pix_name text,
  add column if not exists pix_city text;

create type ligconstru.payment_method as enum ('dinheiro', 'pix', 'debito', 'credito');
create type ligconstru.cash_movement_kind as enum ('sangria', 'suprimento', 'estorno');
create type ligconstru.sale_status as enum ('concluida', 'cancelada');

-- Um caixa por operador: cada um abre, movimenta e fecha o seu.
create table ligconstru.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  store_id uuid not null references ligconstru.stores (id),
  number bigint not null,
  opened_by uuid not null references auth.users (id),
  opened_at timestamptz not null default now(),
  opening_amount numeric(14, 2) not null default 0 check (opening_amount >= 0),
  closed_by uuid references auth.users (id),
  closed_at timestamptz,
  -- gravados no fechamento
  expected_cash numeric(14, 2),
  counted_cash numeric(14, 2) check (counted_cash >= 0),
  difference numeric(14, 2) generated always as (counted_cash - expected_cash) stored,
  notes text,
  unique (tenant_id, number),
  check ((closed_at is null) = (counted_cash is null) and (closed_at is null) = (expected_cash is null))
);
create unique index cash_sessions_one_open on ligconstru.cash_sessions (tenant_id, opened_by) where closed_at is null;
create index cash_sessions_tenant_idx on ligconstru.cash_sessions (tenant_id, opened_at desc);

create table ligconstru.sales (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  store_id uuid not null references ligconstru.stores (id),
  session_id uuid not null references ligconstru.cash_sessions (id),
  location_id uuid not null references ligconstru.stock_locations (id),
  number bigint not null,
  -- gerado na tela; repetir o envio (clique duplo, internet instável) devolve a mesma venda
  client_key uuid not null,
  quote_id uuid references ligconstru.quotes (id),
  customer_id uuid references ligconstru.customers (id),
  customer_name text,
  seller_id uuid not null references auth.users (id),
  status ligconstru.sale_status not null default 'concluida',
  items_total numeric(14, 2) not null check (items_total >= 0),
  discount_total numeric(14, 2) not null default 0 check (discount_total >= 0),
  freight numeric(14, 2) not null default 0 check (freight >= 0),
  total numeric(14, 2) not null check (total > 0),
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id),
  cancel_reason text,
  unique (tenant_id, number),
  unique (tenant_id, client_key)
);
create index sales_tenant_created_idx on ligconstru.sales (tenant_id, created_at desc);
create index sales_session_idx on ligconstru.sales (session_id);
create index sales_customer_idx on ligconstru.sales (customer_id) where customer_id is not null;
-- um orçamento só pode ter uma venda ativa
create unique index sales_quote_uniq on ligconstru.sales (quote_id) where quote_id is not null and status = 'concluida';

create table ligconstru.sale_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  sale_id uuid not null references ligconstru.sales (id) on delete cascade,
  position int not null,
  product_id uuid not null references ligconstru.products (id),
  description text not null,
  unit_id uuid not null references ligconstru.units (id),
  unit_code text not null,
  factor numeric(18, 6) not null check (factor > 0),
  qty numeric(14, 4) not null check (qty > 0),
  qty_base numeric(18, 6) generated always as (qty * factor) stored,
  unit_price numeric(14, 4) not null check (unit_price >= 0),
  discount_pct numeric(5, 2) not null default 0 check (discount_pct between 0 and 100),
  -- custo por unidade base no momento da venda, para margem
  unit_cost numeric(14, 4) not null default 0,
  total numeric(14, 2) generated always as (round(qty * unit_price * (1 - discount_pct / 100), 2)) stored
);
create index sale_items_sale_idx on ligconstru.sale_items (sale_id, position);
create index sale_items_product_idx on ligconstru.sale_items (tenant_id, product_id);

create table ligconstru.sale_payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  sale_id uuid not null references ligconstru.sales (id) on delete cascade,
  session_id uuid not null references ligconstru.cash_sessions (id),
  method ligconstru.payment_method not null,
  -- parte da venda paga por esta forma (sem o troco)
  amount numeric(14, 2) not null check (amount > 0),
  -- só dinheiro: quanto o cliente entregou; troco = received - amount
  received numeric(14, 2) check (received is null or (method = 'dinheiro' and received >= amount)),
  installments int not null default 1 check (installments between 1 and 24 and (installments = 1 or method = 'credito'))
);
create index sale_payments_sale_idx on ligconstru.sale_payments (sale_id);
create index sale_payments_session_idx on ligconstru.sale_payments (session_id);

create table ligconstru.cash_movements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  session_id uuid not null references ligconstru.cash_sessions (id) on delete cascade,
  kind ligconstru.cash_movement_kind not null,
  amount numeric(14, 2) not null check (amount > 0),
  reason text,
  sale_id uuid references ligconstru.sales (id) on delete cascade,
  client_key uuid not null default gen_random_uuid(),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  unique (tenant_id, client_key)
);
create index cash_movements_session_idx on ligconstru.cash_movements (session_id);

alter table ligconstru.cash_sessions enable row level security;
alter table ligconstru.sales enable row level security;
alter table ligconstru.sale_items enable row level security;
alter table ligconstru.sale_payments enable row level security;
alter table ligconstru.cash_movements enable row level security;

-- Só leitura. O estoquista não vê dados de venda nem de caixa.
do $$
declare t text;
begin
  foreach t in array array['cash_sessions', 'sales', 'sale_items', 'sale_payments', 'cash_movements'] loop
    execute format('revoke insert, update, delete, truncate on ligconstru.%I from authenticated, anon', t);
    execute format($p$create policy %I on ligconstru.%I for select to authenticated using (
      tenant_id in (select m.tenant_id from ligconstru.memberships m
                    where m.user_id = (select auth.uid()) and m.role <> 'estoquista'))$p$, t || '_select', t);
  end loop;
end $$;

-- Dinheiro que deveria estar na gaveta. A venda conta sempre no caixa em que foi feita e o
-- cancelamento sai como estorno do caixa que devolveu o dinheiro, então um caixa fechado nunca muda.
create or replace function ligconstru.cash_expected(p_session uuid)
returns numeric
language sql
stable
security invoker
set search_path = ''
as $$
  select s.opening_amount
    + coalesce((select sum(p.amount) from ligconstru.sale_payments p where p.session_id = s.id and p.method = 'dinheiro'), 0)
    + coalesce((select sum(case when m.kind = 'suprimento' then m.amount else -m.amount end)
                from ligconstru.cash_movements m where m.session_id = s.id), 0)
  from ligconstru.cash_sessions s where s.id = p_session;
$$;

-- Resumo do caixa. by_method não conta vendas canceladas (é o que confere com a maquininha e o extrato do Pix);
-- cash_sales conta, porque a devolução aparece à parte como estorno.
create or replace function ligconstru.cash_summary(p_session uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'expected', ligconstru.cash_expected(p_session),
    'cash_sales', (select coalesce(sum(p.amount), 0) from ligconstru.sale_payments p where p.session_id = p_session and p.method = 'dinheiro'),
    'movements', (select coalesce(jsonb_object_agg(x.kind, x.v), '{}'::jsonb) from
      (select m.kind, sum(m.amount) as v from ligconstru.cash_movements m where m.session_id = p_session group by m.kind) x),
    'by_method', (select coalesce(jsonb_object_agg(x.method, x.v), '{}'::jsonb) from
      (select p.method, sum(p.amount) as v from ligconstru.sale_payments p join ligconstru.sales s on s.id = p.sale_id
       where p.session_id = p_session and s.status = 'concluida' group by p.method) x),
    'sales_count', (select count(*) from ligconstru.sales s where s.session_id = p_session and s.status = 'concluida'),
    'sales_total', (select coalesce(sum(s.total), 0) from ligconstru.sales s where s.session_id = p_session and s.status = 'concluida'),
    'cancelled_count', (select count(*) from ligconstru.sales s where s.session_id = p_session and s.status = 'cancelada'));
$$;

create or replace function ligconstru.open_cash(p_store uuid, p_amount numeric)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant uuid;
  v_id uuid;
begin
  select tenant_id into v_tenant from ligconstru.stores where id = p_store;
  if v_tenant is null or not ligconstru.has_role(v_tenant, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[]) then
    raise exception 'Sem permissão para abrir caixa.';
  end if;
  if p_amount is null or p_amount < 0 then raise exception 'O fundo de troco não pode ser negativo.'; end if;
  -- clique duplo: devolve o caixa que já está aberto
  perform pg_advisory_xact_lock(hashtextextended('ligconstru.open_cash' || v_tenant::text || v_uid::text, 0));
  select id into v_id from ligconstru.cash_sessions where tenant_id = v_tenant and opened_by = v_uid and closed_at is null;
  if v_id is not null then return v_id; end if;
  insert into ligconstru.cash_sessions (tenant_id, store_id, number, opened_by, opening_amount)
  values (v_tenant, p_store, ligconstru.next_number(v_tenant, 'cash_session'), v_uid, round(p_amount, 2))
  returning id into v_id;
  return v_id;
end;
$$;

-- Trava o caixa e confere se está aberto e se o usuário pode mexer nele (o próprio operador, gerente ou dono).
create or replace function ligconstru.lock_cash_session(p_session uuid)
returns ligconstru.cash_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare s ligconstru.cash_sessions;
begin
  select * into s from ligconstru.cash_sessions where id = p_session for update;
  if s.id is null
     or not ligconstru.has_role(s.tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[])
     or (s.opened_by <> auth.uid() and not ligconstru.has_role(s.tenant_id, array['dono', 'gerente']::ligconstru.member_role[])) then
    raise exception 'Caixa não encontrado.';
  end if;
  if s.closed_at is not null then raise exception 'Este caixa já foi fechado.'; end if;
  return s;
end;
$$;

create or replace function ligconstru.add_cash_movement(p_session uuid, p_kind text, p_amount numeric, p_reason text, p_key uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s ligconstru.cash_sessions;
  v_id uuid;
  v_amount numeric := round(p_amount, 2);
begin
  s := ligconstru.lock_cash_session(p_session);
  select id into v_id from ligconstru.cash_movements where tenant_id = s.tenant_id and client_key = p_key;
  if v_id is not null then return v_id; end if;
  if p_kind is null or p_kind not in ('sangria', 'suprimento') then raise exception 'Tipo de movimento inválido.'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'Informe um valor maior que zero.'; end if;
  if p_kind = 'sangria' and v_amount > ligconstru.cash_expected(s.id) then
    raise exception 'A sangria é maior que o dinheiro em caixa.';
  end if;
  insert into ligconstru.cash_movements (tenant_id, session_id, kind, amount, reason, client_key, created_by)
  values (s.tenant_id, s.id, p_kind::ligconstru.cash_movement_kind, v_amount, nullif(trim(p_reason), ''), p_key, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function ligconstru.close_cash(p_session uuid, p_counted numeric, p_notes text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare s ligconstru.cash_sessions;
begin
  s := ligconstru.lock_cash_session(p_session);
  if p_counted is null or p_counted < 0 then raise exception 'Informe quanto dinheiro foi contado.'; end if;
  update ligconstru.cash_sessions set
    closed_at = now(), closed_by = auth.uid(), counted_cash = round(p_counted, 2),
    expected_cash = ligconstru.cash_expected(s.id), notes = nullif(trim(p_notes), '')
  where id = s.id;
end;
$$;

-- Finaliza a venda: itens, pagamento e baixa de estoque, tudo ou nada.
-- p_items: [{product_id, unit_id, qty, discount_pct}] (preço sempre do cadastro).
-- Com p_quote os itens, preços, desconto e frete vêm do orçamento e p_items é ignorado.
-- p_payments: [{method, amount, received, installments}]; a soma precisa fechar com o total.
create or replace function ligconstru.finalize_sale(
  p_session uuid, p_key uuid, p_location uuid, p_items jsonb, p_payments jsonb,
  p_customer uuid default null, p_customer_name text default null,
  p_discount numeric default 0, p_quote uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s ligconstru.cash_sessions;
  q ligconstru.quotes;
  v_sale uuid;
  v_discount numeric := round(coalesce(p_discount, 0), 2);
  v_freight numeric := 0;
  v_customer uuid := p_customer;
  v_customer_name text := nullif(trim(p_customer_name), '');
  v_items numeric;
  v_paid numeric;
  v_total numeric;
  r record;
  v_n int := 0;
begin
  s := ligconstru.lock_cash_session(p_session);
  if p_key is null then raise exception 'Venda sem identificador.'; end if;
  select id into v_sale from ligconstru.sales where tenant_id = s.tenant_id and client_key = p_key;
  if v_sale is not null then return v_sale; end if;
  if s.opened_by <> auth.uid() then raise exception 'Venda só no seu próprio caixa.'; end if;

  if not exists (select 1 from ligconstru.stock_locations l
                 where l.id = p_location and l.tenant_id = s.tenant_id and l.store_id = s.store_id and l.active) then
    raise exception 'Local de estoque inválido.';
  end if;

  create temp table if not exists _sale_items (
    position int, product_id uuid, description text, unit_id uuid, unit_code text, factor numeric,
    qty numeric(14, 4), unit_price numeric(14, 4), discount_pct numeric(5, 2), unit_cost numeric
  ) on commit drop;
  truncate pg_temp._sale_items;

  if p_quote is not null then
    select * into q from ligconstru.quotes where id = p_quote and tenant_id = s.tenant_id for update;
    if q.id is null then raise exception 'Orçamento não encontrado.'; end if;
    if q.status = 'convertido' then raise exception 'Este orçamento já virou venda.'; end if;
    if q.status not in ('rascunho', 'enviado', 'aprovado') then raise exception 'Este orçamento não está aberto.'; end if;
    if q.status <> 'aprovado' and q.valid_until < (now() at time zone 'America/Sao_Paulo')::date then
      raise exception 'Este orçamento venceu. Reabra o orçamento antes de vender.';
    end if;
    v_discount := q.discount_total;
    v_freight := q.freight;
    v_customer := q.customer_id;
    v_customer_name := q.customer_name;
    insert into pg_temp._sale_items
    select row_number() over (order by i.position, i.id), i.product_id, i.description, i.unit_id, i.unit_code, i.factor,
           i.qty, i.unit_price, i.discount_pct, p.cost_price
    from ligconstru.quote_items i join ligconstru.products p on p.id = i.product_id
    where i.quote_id = q.id;
  else
    if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Adicione pelo menos um item.'; end if;
    for r in
      select e.ord, (e.v ->> 'qty')::numeric as qty, coalesce((e.v ->> 'discount_pct')::numeric, 0) as disc,
             p.id as product_id, p.name, p.sale_price, p.cost_price, p.active,
             pu.unit_id, pu.factor, pu.allow_fraction, pu.sellable, u.code
      from jsonb_array_elements(p_items) with ordinality e(v, ord)
      left join ligconstru.products p on p.id = (e.v ->> 'product_id')::uuid and p.tenant_id = s.tenant_id
      left join ligconstru.product_units pu on pu.product_id = p.id and pu.unit_id = (e.v ->> 'unit_id')::uuid
      left join ligconstru.units u on u.id = pu.unit_id
      order by e.ord
    loop
      if r.product_id is null or not r.active then raise exception 'Produto não encontrado ou inativo.'; end if;
      if r.unit_id is null or not r.sellable then raise exception '%: unidade de venda inválida.', r.name; end if;
      if r.qty is null or r.qty <= 0 then raise exception '%: quantidade inválida.', r.name; end if;
      if not r.allow_fraction and r.qty <> trunc(r.qty) then raise exception '%: % não aceita quantidade fracionada.', r.name, r.code; end if;
      if r.disc < 0 or r.disc > 100 then raise exception '%: desconto deve ficar entre 0 e 100%%.', r.name; end if;
      insert into pg_temp._sale_items values
        (r.ord, r.product_id, r.name, r.unit_id, r.code, r.factor, r.qty, round(r.sale_price * r.factor, 2), r.disc, r.cost_price);
    end loop;
    if v_customer is not null and not exists (select 1 from ligconstru.customers c where c.id = v_customer and c.tenant_id = s.tenant_id) then
      raise exception 'Cliente não encontrado.';
    end if;
  end if;

  select count(*), coalesce(sum(round(i.qty * i.unit_price * (1 - i.discount_pct / 100), 2)), 0)
    into v_n, v_items from pg_temp._sale_items i;
  if v_n = 0 then raise exception 'Adicione pelo menos um item.'; end if;
  if v_discount < 0 or v_discount > v_items then raise exception 'O desconto não pode passar do valor dos itens.'; end if;
  v_total := v_items - v_discount + v_freight;
  if v_total <= 0 then raise exception 'O total da venda precisa ser maior que zero.'; end if;

  if jsonb_typeof(p_payments) is distinct from 'array' then raise exception 'Informe o pagamento.'; end if;
  select coalesce(sum(round((e ->> 'amount')::numeric, 2)), 0) into v_paid from jsonb_array_elements(p_payments) e;
  if v_paid <> v_total then
    raise exception 'O pagamento (R$ %) não fecha com o total da venda (R$ %). Se o preço mudou no cadastro, atualize a tela.', v_paid, v_total;
  end if;

  insert into ligconstru.sales (tenant_id, store_id, session_id, location_id, number, client_key, quote_id, customer_id,
                                customer_name, seller_id, items_total, discount_total, freight, total)
  values (s.tenant_id, s.store_id, s.id, p_location, ligconstru.next_number(s.tenant_id, 'sale'), p_key, p_quote, v_customer,
          case when v_customer is null then v_customer_name end,
          -- venda vinda de orçamento fica com o vendedor do orçamento
          coalesce(q.seller_id, auth.uid()), v_items, v_discount, v_freight, v_total)
  returning id into v_sale;

  insert into ligconstru.sale_items (tenant_id, sale_id, position, product_id, description, unit_id, unit_code, factor, qty, unit_price, discount_pct, unit_cost)
  select s.tenant_id, v_sale, i.position, i.product_id, i.description, i.unit_id, i.unit_code, i.factor, i.qty, i.unit_price, i.discount_pct, i.unit_cost
  from pg_temp._sale_items i;

  insert into ligconstru.sale_payments (tenant_id, sale_id, session_id, method, amount, received, installments)
  select s.tenant_id, v_sale, s.id, (e ->> 'method')::ligconstru.payment_method, round((e ->> 'amount')::numeric, 2),
         round((e ->> 'received')::numeric, 2), coalesce((e ->> 'installments')::int, 1)
  from jsonb_array_elements(p_payments) e;

  -- A venda não é barrada por falta de saldo: o balcão não pode parar por causa de um cadastro atrasado.
  insert into ligconstru.stock_movements (tenant_id, product_id, location_id, qty_base, kind, unit_cost, ref_type, ref_id, created_by)
  select s.tenant_id, i.product_id, p_location, -sum(i.qty_base), 'venda', max(i.unit_cost), 'sale', v_sale, auth.uid()
  from ligconstru.sale_items i where i.sale_id = v_sale
  group by i.product_id;

  if p_quote is not null then
    update ligconstru.quotes set status = 'convertido' where id = p_quote;
  end if;
  return v_sale;
end;
$$;

-- Cancela a venda: devolve o estoque, libera o orçamento e registra a saída do dinheiro devolvido.
create or replace function ligconstru.cancel_sale(p_sale uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v ligconstru.sales;
  v_cash numeric;
  v_session uuid;
begin
  select * into v from ligconstru.sales where id = p_sale;
  if v.id is null or not ligconstru.has_role(v.tenant_id, array['dono', 'gerente']::ligconstru.member_role[]) then
    raise exception 'Só o dono ou o gerente pode cancelar vendas.';
  end if;
  if nullif(trim(p_reason), '') is null then raise exception 'Informe o motivo do cancelamento.'; end if;

  -- mesma ordem de travas da venda: primeiro o caixa, depois a venda
  select coalesce(sum(amount), 0) into v_cash from ligconstru.sale_payments where sale_id = v.id and method = 'dinheiro';
  if v_cash > 0 then
    -- devolve do caixa da venda se ainda estiver aberto; senão, do caixa de quem cancela
    select id into v_session from ligconstru.cash_sessions where id = v.session_id and closed_at is null for update;
    if v_session is null then
      select id into v_session from ligconstru.cash_sessions
      where tenant_id = v.tenant_id and opened_by = auth.uid() and closed_at is null for update;
    end if;
    if v_session is null then
      raise exception 'O caixa desta venda já fechou. Abra o seu caixa para devolver o dinheiro.';
    end if;
  end if;

  select * into v from ligconstru.sales where id = p_sale for update;
  if v.status = 'cancelada' then return; end if;

  if v_cash > 0 then
    if v_cash > ligconstru.cash_expected(v_session) then
      raise exception 'Não há dinheiro suficiente no caixa para devolver. Registre um suprimento antes.';
    end if;
    insert into ligconstru.cash_movements (tenant_id, session_id, kind, amount, reason, sale_id, created_by)
    values (v.tenant_id, v_session, 'estorno', v_cash, 'Venda #' || v.number || ' cancelada', v.id, auth.uid());
  end if;

  update ligconstru.sales set status = 'cancelada', cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason)
  where id = v.id;

  insert into ligconstru.stock_movements (tenant_id, product_id, location_id, qty_base, kind, unit_cost, ref_type, ref_id, note, created_by)
  select m.tenant_id, m.product_id, m.location_id, -m.qty_base, 'devolucao', m.unit_cost, 'sale', v.id,
         'Venda #' || v.number || ' cancelada', auth.uid()
  from ligconstru.stock_movements m where m.ref_type = 'sale' and m.ref_id = v.id and m.kind = 'venda' and m.tenant_id = v.tenant_id;

  if v.quote_id is not null then
    update ligconstru.quotes set status = 'aprovado' where id = v.quote_id and status = 'convertido';
  end if;
end;
$$;

-- Busca do PDV: código, código de barras (produto ou embalagem) ou partes do nome, sem depender de acento.
create or replace function ligconstru.fold(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select translate(lower(p), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc');
$$;

create or replace function ligconstru.search_products(p_tenant uuid, p_term text, p_location uuid default null, p_limit int default 20)
returns table (id uuid, sku text, name text, brand text, base_code text, sale_price numeric, stock numeric, exact_unit_id uuid, exact boolean, units jsonb)
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (
    select trim(coalesce(p_term, '')) as raw,
           array(select '%' || replace(replace(replace(w, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                 from regexp_split_to_table(ligconstru.fold(trim(coalesce(p_term, ''))), '\s+') w where w <> '') as words
  ), hit as (
    select p.id, p.sku, p.name, p.brand, p.base_unit_id, p.sale_price, pe.unit_id as exact_unit_id,
           (t.raw <> '' and (p.ean = t.raw or lower(p.sku) = lower(t.raw) or pe.unit_id is not null)) as exact
    from ligconstru.products p
    cross join t
    left join lateral (
      select pu.unit_id from ligconstru.product_units pu
      where pu.product_id = p.id and pu.ean = t.raw and t.raw <> '' and pu.sellable limit 1
    ) pe on true
    where p.tenant_id = p_tenant and p.active
      and (pe.unit_id is not null or p.ean = t.raw
           or ligconstru.fold(p.sku || ' ' || p.name || ' ' || coalesce(p.brand, '')) like all (t.words))
    order by 8 desc, p.name
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  )
  select h.id, h.sku, h.name, h.brand, bu.code, h.sale_price,
         coalesce((select sum(m.qty_base) from ligconstru.stock_movements m
                   where m.tenant_id = p_tenant and m.product_id = h.id and (p_location is null or m.location_id = p_location)), 0),
         h.exact_unit_id, h.exact,
         (select coalesce(jsonb_agg(jsonb_build_object('id', pu.unit_id, 'code', u.code, 'factor', pu.factor,
                                                       'allowFraction', pu.allow_fraction) order by pu.factor), '[]'::jsonb)
          from ligconstru.product_units pu join ligconstru.units u on u.id = pu.unit_id
          where pu.product_id = h.id and pu.sellable)
  from hit h join ligconstru.units bu on bu.id = h.base_unit_id
  order by h.exact desc, h.name;
$$;

-- Permissões: nada para anônimo; lock_cash_session é interna.
revoke execute on function
  ligconstru.cash_expected(uuid), ligconstru.cash_summary(uuid), ligconstru.open_cash(uuid, numeric), ligconstru.lock_cash_session(uuid),
  ligconstru.add_cash_movement(uuid, text, numeric, text, uuid), ligconstru.close_cash(uuid, numeric, text),
  ligconstru.finalize_sale(uuid, uuid, uuid, jsonb, jsonb, uuid, text, numeric, uuid), ligconstru.cancel_sale(uuid, text),
  ligconstru.fold(text), ligconstru.search_products(uuid, text, uuid, int)
from public, anon, authenticated;
grant execute on function
  ligconstru.cash_expected(uuid), ligconstru.cash_summary(uuid), ligconstru.open_cash(uuid, numeric),
  ligconstru.add_cash_movement(uuid, text, numeric, text, uuid), ligconstru.close_cash(uuid, numeric, text),
  ligconstru.finalize_sale(uuid, uuid, uuid, jsonb, jsonb, uuid, text, numeric, uuid), ligconstru.cancel_sale(uuid, text),
  ligconstru.fold(text), ligconstru.search_products(uuid, text, uuid, int)
to authenticated, service_role;
