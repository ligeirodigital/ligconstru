-- Clientes, obras e orçamentos.

create type erp.person_kind as enum ('PF', 'PJ');

create table erp.customers (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references erp.tenants (id) on delete cascade,
  kind erp.person_kind not null default 'PF',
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
create index customers_tenant_name_idx on erp.customers (tenant_id, name);
create unique index customers_document_uniq on erp.customers (tenant_id, document) where document is not null;

create table erp.job_sites (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references erp.tenants (id) on delete cascade,
  customer_id uuid not null references erp.customers (id) on delete cascade,
  name text not null,
  address text not null,
  contact_name text,
  contact_phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index job_sites_customer_idx on erp.job_sites (customer_id);

-- Numeração sequencial por empresa (orçamentos, pedidos...).
create table erp.tenant_counters (
  tenant_id uuid not null references erp.tenants (id) on delete cascade,
  name text not null,
  value bigint not null default 0,
  primary key (tenant_id, name)
);

create or replace function erp.next_number(p_tenant uuid, p_name text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare v bigint;
begin
  if not erp.is_member(p_tenant) then raise exception 'sem acesso'; end if;
  insert into erp.tenant_counters (tenant_id, name, value) values (p_tenant, p_name, 1)
  on conflict (tenant_id, name) do update set value = erp.tenant_counters.value + 1
  returning value into v;
  return v;
end;
$$;
revoke all on function erp.next_number(uuid, text) from public, anon;
grant execute on function erp.next_number(uuid, text) to authenticated;

create type erp.quote_status as enum ('rascunho', 'enviado', 'aprovado', 'recusado', 'convertido', 'expirado');

create table erp.quotes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references erp.tenants (id) on delete cascade,
  store_id uuid not null references erp.stores (id),
  number bigint not null,
  customer_id uuid references erp.customers (id),
  job_site_id uuid references erp.job_sites (id),
  -- cliente de balcão sem cadastro
  customer_name text,
  customer_phone text,
  seller_id uuid default auth.uid() references auth.users (id),
  status erp.quote_status not null default 'rascunho',
  valid_until date not null default (current_date + 7),
  discount_total numeric(14, 2) not null default 0 check (discount_total >= 0),
  freight numeric(14, 2) not null default 0 check (freight >= 0),
  notes text,
  share_token text not null default replace(gen_random_uuid()::text, '-', '') unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, number)
);
create index quotes_tenant_created_idx on erp.quotes (tenant_id, created_at desc);
create trigger quotes_touch before update on erp.quotes
  for each row execute function erp.touch_updated_at();

create or replace function erp.quotes_set_number()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.number is null then
    new.number := erp.next_number(new.tenant_id, 'quote');
  end if;
  return new;
end;
$$;
create trigger quotes_set_number before insert on erp.quotes
  for each row execute function erp.quotes_set_number();

-- Item guarda o que o cliente pediu (medida e unidade) e o equivalente na unidade base.
create table erp.quote_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references erp.tenants (id) on delete cascade,
  quote_id uuid not null references erp.quotes (id) on delete cascade,
  position int not null default 0,
  product_id uuid not null references erp.products (id),
  description text not null,
  unit_id uuid not null references erp.units (id),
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
create index quote_items_quote_idx on erp.quote_items (quote_id, position);

create view erp.quote_totals
with (security_invoker = true) as
select q.id as quote_id, q.tenant_id,
       coalesce(sum(i.total), 0) as items_total,
       coalesce(sum(i.total), 0) - q.discount_total + q.freight as grand_total,
       count(i.id) as item_count
from erp.quotes q
left join erp.quote_items i on i.quote_id = q.id
group by q.id;

alter table erp.customers enable row level security;
alter table erp.job_sites enable row level security;
alter table erp.tenant_counters enable row level security;
alter table erp.quotes enable row level security;
alter table erp.quote_items enable row level security;

create policy customers_select on erp.customers for select to authenticated
  using (erp.is_member(tenant_id));
create policy customers_write on erp.customers for all to authenticated
  using (erp.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::erp.member_role[]))
  with check (erp.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::erp.member_role[]));

create policy job_sites_select on erp.job_sites for select to authenticated
  using (erp.is_member(tenant_id));
create policy job_sites_write on erp.job_sites for all to authenticated
  using (erp.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::erp.member_role[]))
  with check (
    erp.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::erp.member_role[])
    and exists (select 1 from erp.customers c where c.id = customer_id and c.tenant_id = job_sites.tenant_id)
  );

create policy tenant_counters_select on erp.tenant_counters for select to authenticated
  using (erp.is_member(tenant_id));

create policy quotes_select on erp.quotes for select to authenticated
  using (erp.is_member(tenant_id));
create policy quotes_write on erp.quotes for all to authenticated
  using (erp.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::erp.member_role[]))
  with check (
    erp.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::erp.member_role[])
    and exists (select 1 from erp.stores s where s.id = store_id and s.tenant_id = quotes.tenant_id)
    and (customer_id is null or exists (select 1 from erp.customers c where c.id = customer_id and c.tenant_id = quotes.tenant_id))
    and (job_site_id is null or exists (select 1 from erp.job_sites j where j.id = job_site_id and j.tenant_id = quotes.tenant_id))
  );

create policy quote_items_select on erp.quote_items for select to authenticated
  using (erp.is_member(tenant_id));
create policy quote_items_write on erp.quote_items for all to authenticated
  using (erp.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::erp.member_role[]))
  with check (
    erp.has_role(tenant_id, array['dono', 'gerente', 'vendedor', 'caixa']::erp.member_role[])
    and exists (select 1 from erp.quotes q where q.id = quote_id and q.tenant_id = quote_items.tenant_id)
    and exists (select 1 from erp.products p where p.id = product_id and p.tenant_id = quote_items.tenant_id)
  );
