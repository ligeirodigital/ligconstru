-- Link público do orçamento (enviado pelo WhatsApp): o cliente vê e aprova sem login.
-- Acesso só pelo token aleatório; as tabelas continuam fechadas por RLS.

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

create or replace function ligconstru.approve_public_quote(p_token text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare n int;
begin
  update ligconstru.quotes set status = 'aprovado'
  where share_token = p_token and length(p_token) >= 24
    and status in ('rascunho', 'enviado') and valid_until >= current_date;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function ligconstru.get_public_quote(text) from public;
revoke all on function ligconstru.approve_public_quote(text) from public;
grant execute on function ligconstru.get_public_quote(text) to anon, authenticated;
grant execute on function ligconstru.approve_public_quote(text) to anon, authenticated;

-- Funções internas não ficam expostas ao anônimo.
revoke execute on all functions in schema ligconstru from anon;
grant execute on function ligconstru.get_public_quote(text) to anon;
grant execute on function ligconstru.approve_public_quote(text) to anon;
grant execute on all functions in schema ligconstru to authenticated, service_role;
