-- Configurações da loja (telefone para o orçamento) e equipe (adicionar usuário por e-mail).

alter table ligconstru.stores add column if not exists phone text;

-- Equipe da empresa com e-mail (auth.users não é legível pelo cliente).
create or replace function ligconstru.list_members(p_tenant uuid)
returns table (user_id uuid, email text, role ligconstru.member_role, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from ligconstru.memberships m
  join auth.users u on u.id = m.user_id
  where m.tenant_id = p_tenant and ligconstru.is_member(p_tenant)
  order by m.created_at;
$$;

-- O dono adiciona alguém que já criou conta no LigConstru, pelo e-mail.
create or replace function ligconstru.add_member(p_tenant uuid, p_email text, p_role ligconstru.member_role)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare v_user uuid;
begin
  if not ligconstru.has_role(p_tenant, array['dono']::ligconstru.member_role[]) then
    raise exception 'apenas o dono pode adicionar usuários';
  end if;
  select id into v_user from auth.users where lower(email) = lower(trim(p_email)) limit 1;
  if v_user is null then
    return 'nao_encontrado';
  end if;
  insert into ligconstru.memberships (tenant_id, user_id, role) values (p_tenant, v_user, p_role)
  on conflict (tenant_id, user_id) do update set role = excluded.role;
  return 'ok';
end;
$$;

-- O dono não pode se remover nem rebaixar o último dono.
create or replace function ligconstru.memberships_keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (tg_op = 'DELETE' or new.role <> 'dono') and old.role = 'dono'
     and not exists (select 1 from ligconstru.memberships m
                     where m.tenant_id = old.tenant_id and m.role = 'dono' and m.user_id <> old.user_id)
     and exists (select 1 from ligconstru.tenants t where t.id = old.tenant_id) then
    raise exception 'a empresa precisa de pelo menos um dono';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger memberships_keep_owner before update or delete on ligconstru.memberships
  for each row execute function ligconstru.memberships_keep_owner();

-- Link público passa a mostrar o telefone da loja.
create or replace function ligconstru.get_public_quote(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'number', q.number,
    'status', q.status,
    'created_at', q.created_at,
    'valid_until', q.valid_until,
    'customer_name', coalesce(c.name, q.customer_name),
    'job_site', j.name,
    'job_address', j.address,
    'notes', q.notes,
    'discount_total', q.discount_total,
    'freight', q.freight,
    'company', t.name,
    'store', s.name,
    'store_address', s.address,
    'store_phone', s.phone,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'description', i.description, 'unit_code', i.unit_code, 'qty', i.qty,
        'unit_price', i.unit_price, 'discount_pct', i.discount_pct, 'total', i.total,
        'measure_note', i.measure_note) order by i.position, i.id)
      from ligconstru.quote_items i where i.quote_id = q.id), '[]'::jsonb)
  )
  from ligconstru.quotes q
  join ligconstru.tenants t on t.id = q.tenant_id
  join ligconstru.stores s on s.id = q.store_id
  left join ligconstru.customers c on c.id = q.customer_id
  left join ligconstru.job_sites j on j.id = q.job_site_id
  where q.share_token = p_token and length(p_token) >= 24;
$$;

revoke execute on function ligconstru.list_members(uuid), ligconstru.add_member(uuid, text, ligconstru.member_role) from public;
revoke execute on all functions in schema ligconstru from anon;
grant execute on function ligconstru.get_public_quote(text) to anon;
grant execute on function ligconstru.approve_public_quote(text) to anon;
grant execute on all functions in schema ligconstru to authenticated, service_role;
