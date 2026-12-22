-- Clientes, obras e orçamentos.

create type ligconstru.person_kind as enum ('PF', 'PJ');

create table ligconstru.customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  kind ligconstru.person_kind not null default 'PF',
  name text not null check (length(trim(name)) > 0),
  document text,
  phone text,
  email text,
  address text,
  credit_limit numeric(14, 2) not null default 0 check (credit_limit >= 0),
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index customers_tenant_name_idx on ligconstru.customers (tenant_id, name);
create unique index customers_document_uniq on ligconstru.customers (tenant_id, document) where document is not null;

create table ligconstru.job_sites (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  customer_id uuid not null references ligconstru.customers (id) on delete cascade,
  name text not null,
  address text not null,
  contact_name text,
  contact_phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index job_sites_customer_idx on ligconstru.job_sites (customer_id);

-- Numeração sequencial por empresa (orçamentos, pedidos...).
create table ligconstru.tenant_counters (
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  name text not null,
  value bigint not null default 0,
  primary key (tenant_id, name)
);

create or replace function ligconstru.next_number(p_tenant uuid, p_name text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare v bigint;
begin
  if not ligconstru.is_member(p_tenant) then raise exception 'sem acesso'; end if;
  insert into ligconstru.tenant_counters (tenant_id, name, value) values (p_tenant, p_name, 1)
  on conflict (tenant_id, name) do update set value = ligconstru.tenant_counters.value + 1
  returning value into v;
  return v;
end;
$$;
revoke all on function ligconstru.next_number(uuid, text) from public, anon;
grant execute on function ligconstru.next_number(uuid, text) to authenticated;

create type ligconstru.quote_status as enum ('rascunho', 'enviado', 'aprovado', 'recusado', 'convertido', 'expirado');

create table ligconstru.quotes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  store_id uuid not null references ligconstru.stores (id),
  number bigint not null,
  customer_id uuid references ligconstru.customers (id),
  job_site_id uuid references ligconstru.job_sites (id),
  -- cliente de balcão sem cadastro
  customer_name text,
  customer_phone text,
  seller_id uuid default auth.uid() references auth.users (id),
  status ligconstru.quote_status not null default 'rascunho',
  valid_until date not null default (current_date + 7),
  discount_total numeric(14, 2) not null default 0 check (discount_total >= 0),
  freight numeric(14, 2) not null default 0 check (freight >= 0),
  notes text,
  share_token text not null default replace(gen_random_uuid()::text, '-', '') unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, number)
);
create index quotes_tenant_created_idx on ligconstru.quotes (tenant_id, created_at desc);
create trigger quotes_touch before update on ligconstru.quotes
  for each row execute function ligconstru.touch_updated_at();

create or replace function ligconstru.quotes_set_number()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.number is null then
    new.number := ligconstru.next_number(new.tenant_id, 'quote');
  end if;
  return new;
end;
$$;
create trigger quotes_set_number before insert on ligconstru.quotes
  for each row execute function ligconstru.quotes_set_number();

-- Item guarda o que o cliente pediu (medida e unidade) e o equivalente na unidade base.
create table ligconstru.quote_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  quote_id uuid not null references ligconstru.quotes (id) on delete cascade,
  position int not null default 0,
  product_id uuid not null references ligconstru.products (id),
  description text not null,
  unit_id uuid not null references ligconstru.units (id),
  unit_code text not null,
  factor numeric(18, 6) not null check (factor > 0),
  qty numeric(14, 4) not null check (qty > 0),
  qty_base numeric(18, 6) generated always as (qty * factor) stored,
  -- medida informada pelo vendedor, ex.: "32 m² + 10% de perda"
  measure_note text,
  unit_price numeric(14, 4) not null check (unit_price >= 0),
  discount_pct numeric(5, 2) not null default 0 check (discount_pct between 0 and 100),
  total numeric(14, 2) generated always as (round(qty * unit_price * (1 - discount_pct / 100), 2)) stored
);
create index quote_items_quote_idx on ligconstru.quote_items (quote_id, position);

create view ligconstru.quote_totals
with (security_invoker = true) as
select q.id as quote_id, q.tenant_id,
       coalesce(sum(i.total), 0) as items_total,
       coalesce(sum(i.total), 0) - q.discount_total + q.freight as grand_total,
       count(i.id) as item_count
from ligconstru.quotes q
left join ligconstru.quote_items i on i.quote_id = q.id
group by q.id;

alter table ligconstru.customers enable row level security;
alter table ligconstru.job_sites enable row level security;
alter table ligconstru.tenant_counters enable row level security;
alter table ligconstru.quotes enable row level security;
alter table ligconstru.quote_items enable row level security;

create policy customers_select on ligconstru.customers for select to authenticated
  using (ligconstru.is_member(tenant_id));
create policy customers_write on ligconstru.customers for all to authenticated
  using (ligconstru.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[]))
  with check (ligconstru.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[]));

create policy job_sites_select on ligconstru.job_sites for select to authenticated
  using (ligconstru.is_member(tenant_id));
create policy job_sites_write on ligconstru.job_sites for all to authenticated
  using (ligconstru.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[]))
  with check (
    ligconstru.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[])
    and exists (select 1 from ligconstru.customers c where c.id = customer_id and c.tenant_id = job_sites.tenant_id)
  );

create policy tenant_counters_select on ligconstru.tenant_counters for select to authenticated
  using (ligconstru.is_member(tenant_id));

create policy quotes_select on ligconstru.quotes for select to authenticated
  using (ligconstru.is_member(tenant_id));
create policy quotes_write on ligconstru.quotes for all to authenticated
  using (ligconstru.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[]))
  with check (
    ligconstru.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[])
    and exists (select 1 from ligconstru.stores s where s.id = store_id and s.tenant_id = quotes.tenant_id)
    and (customer_id is null or exists (select 1 from ligconstru.customers c where c.id = customer_id and c.tenant_id = quotes.tenant_id))
    and (job_site_id is null or exists (select 1 from ligconstru.job_sites j where j.id = job_site_id and j.tenant_id = quotes.tenant_id))
  );

create policy quote_items_select on ligconstru.quote_items for select to authenticated
  using (ligconstru.is_member(tenant_id));
create policy quote_items_write on ligconstru.quote_items for all to authenticated
  using (ligconstru.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[]))
  with check (
    ligconstru.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::ligconstru.member_role[])
    and exists (select 1 from ligconstru.quotes q where q.id = quote_id and q.tenant_id = quote_items.tenant_id)
    and exists (select 1 from ligconstru.products p where p.id = product_id and p.tenant_id = quote_items.tenant_id)
  );
