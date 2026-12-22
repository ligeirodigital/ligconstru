-- Base multiempresa: empresas (tenants), membros, lojas e locais de estoque.
-- Todo dado de negócio carrega tenant_id e é protegido por RLS.
-- O ERP vive no schema "ligconstru" para não se misturar com outras tabelas do mesmo projeto Supabase.

create schema if not exists ligconstru;
grant usage on schema ligconstru to anon, authenticated, service_role;
alter default privileges in schema ligconstru grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema ligconstru grant all on tables to service_role;
alter default privileges in schema ligconstru revoke execute on functions from public;


create type ligconstru.member_role as enum ('dono', 'gerente', 'vendedor', 'caixa', 'estoquista');

create table ligconstru.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  cnpj text,
  created_at timestamptz not null default now()
);

create table ligconstru.memberships (
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role ligconstru.member_role not null default 'vendedor',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index memberships_user_idx on ligconstru.memberships (user_id);

create table ligconstru.stores (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  name text not null,
  cnpj text,
  address text,
  created_at timestamptz not null default now()
);
create index stores_tenant_idx on ligconstru.stores (tenant_id);

create table ligconstru.stock_locations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references ligconstru.tenants (id) on delete cascade,
  store_id uuid not null references ligconstru.stores (id) on delete cascade,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (store_id, name)
);
create index stock_locations_tenant_idx on ligconstru.stock_locations (tenant_id);

-- Funções de apoio às políticas. SECURITY DEFINER evita recursão de RLS em memberships.
create or replace function ligconstru.is_member(t uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from ligconstru.memberships m
    where m.tenant_id = t and m.user_id = (select auth.uid())
  );
$$;

create or replace function ligconstru.has_role(t uuid, roles ligconstru.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from ligconstru.memberships m
    where m.tenant_id = t and m.user_id = (select auth.uid()) and m.role = any (roles)
  );
$$;

alter table ligconstru.tenants enable row level security;
alter table ligconstru.memberships enable row level security;
alter table ligconstru.stores enable row level security;
alter table ligconstru.stock_locations enable row level security;

create policy tenants_select on ligconstru.tenants for select to authenticated
  using (ligconstru.is_member(id));
create policy tenants_update on ligconstru.tenants for update to authenticated
  using (ligconstru.has_role(id, array['dono']::ligconstru.member_role[]));

create policy memberships_select on ligconstru.memberships for select to authenticated
  using (ligconstru.is_member(tenant_id));
create policy memberships_manage on ligconstru.memberships for all to authenticated
  using (ligconstru.has_role(tenant_id, array['dono']::ligconstru.member_role[]))
  with check (ligconstru.has_role(tenant_id, array['dono']::ligconstru.member_role[]));

create policy stores_select on ligconstru.stores for select to authenticated
  using (ligconstru.is_member(tenant_id));
create policy stores_manage on ligconstru.stores for all to authenticated
  using (ligconstru.has_role(tenant_id, array['dono', 'gerente']::ligconstru.member_role[]))
  with check (ligconstru.has_role(tenant_id, array['dono', 'gerente']::ligconstru.member_role[]));

create policy stock_locations_select on ligconstru.stock_locations for select to authenticated
  using (ligconstru.is_member(tenant_id));
create policy stock_locations_manage on ligconstru.stock_locations for all to authenticated
  using (ligconstru.has_role(tenant_id, array['dono', 'gerente']::ligconstru.member_role[]))
  with check (ligconstru.has_role(tenant_id, array['dono', 'gerente']::ligconstru.member_role[]));

-- Cadastro inicial: cria a empresa, torna o usuário dono e abre loja + locais padrão.
create or replace function ligconstru.create_tenant(p_name text, p_cnpj text default null, p_store_name text default 'Loja principal')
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
  insert into ligconstru.tenants (name, cnpj) values (p_name, nullif(trim(p_cnpj), '')) returning id into v_tenant;
  insert into ligconstru.memberships (tenant_id, user_id, role) values (v_tenant, v_uid, 'dono');
  insert into ligconstru.stores (tenant_id, name, cnpj) values (v_tenant, coalesce(nullif(trim(p_store_name), ''), 'Loja principal'), nullif(trim(p_cnpj), ''))
    returning id into v_store;
  insert into ligconstru.stock_locations (tenant_id, store_id, name) values
    (v_tenant, v_store, 'Loja'),
    (v_tenant, v_store, 'Depósito');
  return v_tenant;
end;
$$;

revoke all on function ligconstru.create_tenant(text, text, text) from public, anon;
grant execute on function ligconstru.create_tenant(text, text, text) to authenticated;
