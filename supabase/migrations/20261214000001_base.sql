-- Base multiempresa: empresas (tenants), membros, lojas e locais de estoque.
-- Todo dado de negócio carrega tenant_id e é protegido por RLS.


create type public.member_role as enum ('dono', 'gerente', 'vendedor', 'caixa', 'estoquista');

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  cnpj text,
  created_at timestamptz not null default now()
);

create table public.memberships (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'vendedor',
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id);

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null,
  cnpj text,
  address text,
  created_at timestamptz not null default now()
);
create index stores_tenant_idx on public.stores (tenant_id);

create table public.stock_locations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  name text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (store_id, name)
);
create index stock_locations_tenant_idx on public.stock_locations (tenant_id);

-- Funções de apoio às políticas. SECURITY DEFINER evita recursão de RLS em memberships.
create or replace function public.is_member(t uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.tenant_id = t and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_role(t uuid, roles public.member_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.tenant_id = t and m.user_id = (select auth.uid()) and m.role = any (roles)
  );
$$;

alter table public.tenants enable row level security;
alter table public.memberships enable row level security;
alter table public.stores enable row level security;
alter table public.stock_locations enable row level security;

create policy tenants_select on public.tenants for select to authenticated
  using (public.is_member(id));
create policy tenants_update on public.tenants for update to authenticated
  using (public.has_role(id, array['dono']::public.member_role[]));

create policy memberships_select on public.memberships for select to authenticated
  using (public.is_member(tenant_id));
create policy memberships_manage on public.memberships for all to authenticated
  using (public.has_role(tenant_id, array['dono']::public.member_role[]))
  with check (public.has_role(tenant_id, array['dono']::public.member_role[]));

create policy stores_select on public.stores for select to authenticated
  using (public.is_member(tenant_id));
create policy stores_manage on public.stores for all to authenticated
  using (public.has_role(tenant_id, array['dono', 'gerente']::public.member_role[]))
  with check (public.has_role(tenant_id, array['dono', 'gerente']::public.member_role[]));

create policy stock_locations_select on public.stock_locations for select to authenticated
  using (public.is_member(tenant_id));
create policy stock_locations_manage on public.stock_locations for all to authenticated
  using (public.has_role(tenant_id, array['dono', 'gerente']::public.member_role[]))
  with check (public.has_role(tenant_id, array['dono', 'gerente']::public.member_role[]));

-- Cadastro inicial: cria a empresa, torna o usuário dono e abre loja + locais padrão.
create or replace function public.create_tenant(p_name text, p_cnpj text default null, p_store_name text default 'Loja principal')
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
  insert into public.tenants (name, cnpj) values (p_name, nullif(trim(p_cnpj), '')) returning id into v_tenant;
  insert into public.memberships (tenant_id, user_id, role) values (v_tenant, v_uid, 'dono');
  insert into public.stores (tenant_id, name, cnpj) values (v_tenant, coalesce(nullif(trim(p_store_name), ''), 'Loja principal'), nullif(trim(p_cnpj), ''))
    returning id into v_store;
  insert into public.stock_locations (tenant_id, store_id, name) values
    (v_tenant, v_store, 'Loja'),
    (v_tenant, v_store, 'Depósito');
  return v_tenant;
end;
$$;

revoke all on function public.create_tenant(text, text, text) from public, anon;
grant execute on function public.create_tenant(text, text, text) to authenticated;
