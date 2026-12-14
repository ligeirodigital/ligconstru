-- Unidades, produtos com conversão de unidades e estoque por movimentos.

create type public.unit_kind as enum ('contagem', 'linear', 'area', 'volume', 'massa');

-- tenant_id nulo = unidade padrão do sistema, visível para todos.
create table public.units (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references public.tenants (id) on delete cascade,
  code text not null check (code = upper(code) and length(code) between 1 and 6),
  name text not null,
  kind public.unit_kind not null,
  created_at timestamptz not null default now()
);
create unique index units_code_uniq on public.units (coalesce(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

insert into public.units (code, name, kind) values
  ('UN', 'Unidade', 'contagem'),
  ('PC', 'Peça', 'contagem'),
  ('CX', 'Caixa', 'contagem'),
  ('PCT', 'Pacote', 'contagem'),
  ('SC', 'Saco', 'contagem'),
  ('LT', 'Lata', 'contagem'),
  ('GL', 'Galão', 'contagem'),
  ('BD', 'Balde', 'contagem'),
  ('RL', 'Rolo', 'contagem'),
  ('BR', 'Barra', 'contagem'),
  ('MIL', 'Milheiro', 'contagem'),
  ('PAR', 'Par', 'contagem'),
  ('KIT', 'Kit', 'contagem'),
  ('M', 'Metro', 'linear'),
  ('M2', 'Metro quadrado', 'area'),
  ('M3', 'Metro cúbico', 'volume'),
  ('KG', 'Quilo', 'massa'),
  ('TON', 'Tonelada', 'massa'),
  ('L', 'Litro', 'volume');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  sku text not null,
  ean text,
  name text not null check (length(trim(name)) > 0),
  brand text,
  ncm text check (ncm is null or ncm ~ '^[0-9]{8}$'),
  cest text check (cest is null or cest ~ '^[0-9]{7}$'),
  base_unit_id uuid not null references public.units (id),
  -- preço e custo sempre por unidade base
  sale_price numeric(14, 4) not null default 0 check (sale_price >= 0),
  cost_price numeric(14, 4) not null default 0 check (cost_price >= 0),
  -- perda padrão sugerida no cálculo por medida (ex.: 10% em piso)
  loss_pct numeric(5, 2) not null default 0 check (loss_pct between 0 and 100),
  min_stock numeric(14, 4) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, sku)
);
create index products_tenant_name_idx on public.products (tenant_id, name);
create unique index products_ean_uniq on public.products (tenant_id, ean) where ean is not null;

-- Cada unidade em que o produto é vendido ou comprado, com o fator para a unidade base.
-- Ex.: piso com base M2 e embalagem CX de 2,08 m² => (CX, factor 2.08, allow_fraction false).
create table public.product_units (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  unit_id uuid not null references public.units (id),
  factor numeric(18, 6) not null check (factor > 0),
  allow_fraction boolean not null default false,
  sellable boolean not null default true,
  ean text,
  unique (product_id, unit_id)
);
create index product_units_tenant_idx on public.product_units (tenant_id);

-- A unidade base entra sozinha, com fator 1.
create or replace function public.products_add_base_unit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.product_units (tenant_id, product_id, unit_id, factor, allow_fraction)
  values (new.tenant_id, new.id, new.base_unit_id, 1,
          (select u.kind <> 'contagem' from public.units u where u.id = new.base_unit_id))
  on conflict (product_id, unit_id) do update set factor = 1;
  return new;
end;
$$;
create trigger products_add_base_unit after insert on public.products
  for each row execute function public.products_add_base_unit();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

create type public.movement_kind as enum ('entrada', 'saida', 'ajuste', 'transferencia', 'venda', 'devolucao');

-- Livro de estoque: o saldo é sempre a soma dos movimentos, nunca um campo editado.
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  product_id uuid not null references public.products (id),
  location_id uuid not null references public.stock_locations (id),
  qty_base numeric(18, 6) not null check (qty_base <> 0),
  kind public.movement_kind not null,
  unit_cost numeric(14, 4),
  ref_type text,
  ref_id uuid,
  transfer_group uuid,
  note text,
  created_by uuid default auth.uid() references auth.users (id),
  created_at timestamptz not null default now()
);
create index stock_movements_product_idx on public.stock_movements (tenant_id, product_id, location_id);

create view public.stock_balances
with (security_invoker = true) as
select m.tenant_id, m.product_id, m.location_id, sum(m.qty_base) as qty_base
from public.stock_movements m
group by m.tenant_id, m.product_id, m.location_id;

-- Transferência entre locais em uma transação só.
create or replace function public.transfer_stock(p_product uuid, p_from uuid, p_to uuid, p_qty_base numeric, p_note text default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_tenant uuid;
  v_group uuid := gen_random_uuid();
begin
  if p_qty_base <= 0 then raise exception 'quantidade deve ser positiva'; end if;
  if p_from = p_to then raise exception 'origem e destino iguais'; end if;
  select tenant_id into v_tenant from public.products where id = p_product;
  if v_tenant is null then raise exception 'produto não encontrado'; end if;
  insert into public.stock_movements (tenant_id, product_id, location_id, qty_base, kind, transfer_group, note)
  values (v_tenant, p_product, p_from, -p_qty_base, 'transferencia', v_group, p_note),
         (v_tenant, p_product, p_to, p_qty_base, 'transferencia', v_group, p_note);
  return v_group;
end;
$$;

alter table public.units enable row level security;
alter table public.products enable row level security;
alter table public.product_units enable row level security;
alter table public.stock_movements enable row level security;

create policy units_select on public.units for select to authenticated
  using (tenant_id is null or public.is_member(tenant_id));
create policy units_manage on public.units for all to authenticated
  using (tenant_id is not null and public.has_role(tenant_id, array['dono', 'gerente']::public.member_role[]))
  with check (tenant_id is not null and public.has_role(tenant_id, array['dono', 'gerente']::public.member_role[]));

create policy products_select on public.products for select to authenticated
  using (public.is_member(tenant_id));
create policy products_manage on public.products for all to authenticated
  using (public.has_role(tenant_id, array['dono', 'gerente', 'estoquista']::public.member_role[]))
  with check (
    public.has_role(tenant_id, array['dono', 'gerente', 'estoquista']::public.member_role[])
    and exists (select 1 from public.units u where u.id = base_unit_id and (u.tenant_id is null or u.tenant_id = products.tenant_id))
  );

create policy product_units_select on public.product_units for select to authenticated
  using (public.is_member(tenant_id));
create policy product_units_manage on public.product_units for all to authenticated
  using (public.has_role(tenant_id, array['dono', 'gerente', 'estoquista']::public.member_role[]))
  with check (
    public.has_role(tenant_id, array['dono', 'gerente', 'estoquista']::public.member_role[])
    and exists (select 1 from public.products p where p.id = product_id and p.tenant_id = product_units.tenant_id)
    and exists (select 1 from public.units u where u.id = unit_id and (u.tenant_id is null or u.tenant_id = product_units.tenant_id))
  );

-- Movimentos são imutáveis: só select e insert. Correção = novo movimento de ajuste.
create policy stock_movements_select on public.stock_movements for select to authenticated
  using (public.is_member(tenant_id));
create policy stock_movements_insert on public.stock_movements for insert to authenticated
  with check (
    public.has_role(tenant_id, array['dono', 'gerente', 'estoquista']::public.member_role[])
    and exists (select 1 from public.stock_locations l where l.id = location_id and l.tenant_id = stock_movements.tenant_id)
    and exists (select 1 from public.products p where p.id = product_id and p.tenant_id = stock_movements.tenant_id)
  );
