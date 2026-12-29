import type { Metadata } from "next";
import { getContext, can } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { formatDate } from "@/lib/format";
import { CompanyForm, LocationForm, MemberForm, PixForm, StoreForm } from "./forms";
import { toggleLocation, updateMember } from "./actions";

export const metadata: Metadata = { title: "Configurações" };

const ROLE_HELP: Record<string, string> = {
  dono: "tudo, inclusive equipe e dados da empresa",
  gerente: "tudo, inclusive cancelar vendas; menos equipe e dados da empresa",
  vendedor: "clientes, orçamentos, PDV e o próprio caixa",
  caixa: "clientes, orçamentos, PDV e o próprio caixa",
  estoquista: "produtos e estoque",
};

export default async function ConfiguracoesPage() {
  const ctx = await getContext();
  const supabase = await createClient();
  const [{ data: tenant }, { data: stores }, { data: locations }, { data: members }] = await Promise.all([
    supabase.from("tenants").select("name, cnpj").eq("id", ctx.tenantId).single(),
    supabase.from("stores").select("id, name, address, phone, cnpj, pix_key, pix_name, pix_city").eq("tenant_id", ctx.tenantId).order("created_at"),
    supabase.from("stock_locations").select("id, name, active, store_id").eq("tenant_id", ctx.tenantId).order("name"),
    supabase.rpc("list_members", { p_tenant: ctx.tenantId }),
  ]);
  const admin = can(ctx.role, "admin");
  const owner = ctx.role === "dono";
  const store = stores?.[0];

  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" subtitle="Dados que aparecem no orçamento, locais de estoque e equipe" />

      <section className="card space-y-3">
        <h2 className="font-semibold">Empresa</h2>
        <CompanyForm name={tenant?.name ?? ""} cnpj={tenant?.cnpj ?? null} disabled={!owner} />
      </section>

      {store && (
        <section className="card space-y-3">
          <h2 className="font-semibold">Loja</h2>
          <StoreForm store={store} disabled={!admin} />
        </section>
      )}

      {store && (
        <section className="card space-y-3">
          <div>
            <h2 className="font-semibold">Pix no PDV</h2>
            <p className="text-sm text-stone-600">Com a chave cadastrada, o PDV mostra o QR Code com o valor da venda. O dinheiro cai direto na sua conta e quem está no caixa confere o recebimento no app do banco.</p>
          </div>
          <PixForm store={store} disabled={!admin} />
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold">Locais de estoque</h2>
        <ul className="divide-y divide-stone-100">
          {(locations ?? []).map((l) => (
            <li key={l.id} className="flex items-center justify-between py-2 text-sm">
              <span className={l.active ? "" : "text-stone-400 line-through"}>{l.name}</span>
              {admin && (
                <form action={toggleLocation}>
                  <input type="hidden" name="id" value={l.id} />
                  <input type="hidden" name="active" value={l.active ? "0" : "1"} />
                  <button className="btn-secondary px-3 py-1 text-xs">{l.active ? "Desativar" : "Reativar"}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {admin && store && <LocationForm storeId={store.id} />}
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="font-semibold">Equipe</h2>
          <p className="text-sm text-stone-600">A pessoa cria a própria conta no LigConstru e o dono a adiciona aqui pelo e-mail.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="table">
            <thead><tr><th>E-mail</th><th>Papel</th><th>Desde</th></tr></thead>
            <tbody>
              {((members ?? []) as { user_id: string; email: string; role: string; created_at: string }[]).map((m) => (
                <tr key={m.user_id}>
                  <td>{m.email}{m.user_id === ctx.userId && <span className="badge ml-2">você</span>}</td>
                  <td>
                    {owner && m.user_id !== ctx.userId ? (
                      <form action={updateMember} className="flex gap-2">
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <select className="input w-40 py-1" name="role" defaultValue={m.role}>
                          {Object.keys(ROLE_HELP).map((r) => <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>)}
                          <option value="remover">Remover da empresa</option>
                        </select>
                        <button className="btn-secondary px-3 py-1 text-xs">Aplicar</button>
                      </form>
                    ) : (
                      <span title={ROLE_HELP[m.role]}>{m.role[0].toUpperCase() + m.role.slice(1)}</span>
                    )}
                  </td>
                  <td>{formatDate(m.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {owner && <MemberForm />}
        <ul className="text-xs text-stone-500">
          {Object.entries(ROLE_HELP).map(([r, h]) => <li key={r}><strong className="capitalize">{r}</strong>: {h}</li>)}
        </ul>
      </section>
    </div>
  );
}
