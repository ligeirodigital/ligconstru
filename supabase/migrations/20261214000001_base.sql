-- Base multiempresa: empresas (tenants), membros, lojas e locais de estoque.
-- Todo dado de negócio carrega tenant_id e é protegido por RLS.
-- O ERP vive no schema "erp" para não se misturar com outras tabelas do mesmo projeto Supabase.

create schema if not exists erp;
grant usage on schema erp to anon, authenticated, service_role;
alter default privileges in schema erp grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema erp grant all on tables to service_role;
alter default privileges in schema erp revoke execute on functions from public;


create type erp.member_role as enum ('dono', 'gerente', 'vendedor', 'caixa', 'estoquista');

create table erp.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  cnpj text,
  created_at timestamptz not null default now()
);

create table erp.memberships (
  tenant_id uuid not null references erp.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role erp.member_role not null default 'vendedor',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index memberships_user_idx on erp.memberships (user_id);

create table erp.stores (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references erp.tenants (id) on delete cascade,
  name text not null,
  cnpj text,
  address text,
  created_at timestamptz not null default now()
);
create index stores_tenant_idx on erp.stores (tenant_id);

create table erp.stock_locations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references erp.tenants (id) on delete cascade,
  store_id uuid not null references erp.stores (id) on delete cascade,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (store_id, name)
);
create index stock_locations_tenant_idx on erp.stock_locations (tenant_id);

-- Funções de apoio às políticas. SECURITY DEFINER evita recursão de RLS em memberships.
create or replace function erp.is_member(t uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from erp.memberships m
    where m.tenant_id = t and m.user_id = (select auth.uid())
  );
$$;

create or replace function erp.has_role(t uuid, roles erp.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from erp.memberships m
    where m.tenant_id = t and m.user_id = (select auth.uid()) and m.role = any (roles)
  );
$$;

alter table erp.tenants enable row level security;
alter table erp.memberships enable row level security;
alter table erp.stores enable row level security;
alter table erp.stock_locations enable row level security;

create policy tenants_select on erp.tenants for select to authenticated
  using (erp.is_member(id));
create policy tenants_update on erp.tenants for update to authenticated
  using (erp.has_role(id, array['dono']::erp.member_role[]));

create policy memberships_select on erp.memberships for select to authenticated
  using (erp.is_member(tenant_id));
create policy memberships_manage on erp.memberships for all to authenticated
  using (erp.has_role(tenant_id, array['dono']::erp.member_role[]))
  with check (erp.has_role(tenant_id, array['dono']::erp.member_role[]));

create policy stores_select on erp.stores for select to authenticated
  using (erp.is_member(tenant_id));
create policy stores_manage on erp.stores for all to authenticated
  using (erp.has_role(tenant_id, array['dono', 'gerente']::erp.member_role[]))
  with check (erp.has_role(tenant_id, array['dono', 'gerente']::erp.member_role[]));

create policy stock_locations_select on erp.stock_locations for select to authenticated
  using (erp.is_member(tenant_id));
create policy stock_locations_manage on erp.stock_locations for all to authenticated
  using (erp.has_role(tenant_id, array['dono', 'gerente']::erp.member_role[]))
  with check (erp.has_role(tenant_id, array['dono', 'gerente']::erp.member_role[]));

-- Cadastro inicial: cria a empresa, torna o usuário dono e abre loja + locais padrão.
create or replace function erp.create_tenant(p_name text, p_cnpj text default null, p_store_name text default 'Loja principal')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant uuid;
  v_store uuid;
begin
  if v_uid is null then
    raise exception 'não autenticado';
  end if;
  insert into erp.tenants (name, cnpj) values (p_name, nullif(trim(p_cnpj), '')) returning id into v_tenant;
  insert into erp.memberships (tenant_id, user_id, role) values (v_tenant, v_uid, 'dono');
  insert into erp.stores (tenant_id, name, cnpj) values (v_tenant, coalesce(nullif(trim(p_store_name), ''), 'Loja principal'), nullif(trim(p_cnpj), ''))
    returning id into v_store;
  insert into erp.stock_locations (tenant_id, store_id, name) values
    (v_tenant, v_store, 'Loja'),
    (v_tenant, v_store, 'Depósito');
  return v_tenant;
end;
$$;

revoke all on function erp.create_tenant(text, text, text) from public, anon;
grant execute on function erp.create_tenant(text, text, text) to authenticated;
