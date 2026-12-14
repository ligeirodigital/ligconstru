"use client";

import { useActionState } from "react";
import { addJobSite, saveCustomer, type State } from "./actions";

export interface CustomerData {
  id?: string; kind?: string; name?: string; document?: string | null; phone?: string | null;
  email?: string | null; address?: string | null; credit_limit?: number; notes?: string | null;
}

export function CustomerForm({ c }: { c?: CustomerData }) {
  const [state, action, pending] = useActionState<State, FormData>(saveCustomer, {});
  return (
    <form action={action} className="card grid grid-cols-1 gap-4 md:grid-cols-6">
      {c?.id && <input type="hidden" name="id" value={c.id} />}
      <div>
        <label className="label">Tipo</label>
        <select className="input" name="kind" defaultValue={c?.kind ?? "PF"}><option value="PF">Pessoa física</option><option value="PJ">Empresa</option></select>
      </div>
      <div className="md:col-span-3">
        <label className="label">Nome / razão social</label>
        <input className="input" name="name" required defaultValue={c?.name} />
      </div>
      <div className="md:col-span-2">
        <label className="label">CPF / CNPJ</label>
        <input className="input" name="document" inputMode="numeric" defaultValue={c?.document ?? ""} />
      </div>
      <div className="md:col-span-2">
        <label className="label">WhatsApp / telefone</label>
        <input className="input" name="phone" inputMode="tel" defaultValue={c?.phone ?? ""} placeholder="(11) 99999-0000" />
      </div>
      <div className="md:col-span-2">
        <label className="label">E-mail</label>
        <input className="input" name="email" type="email" defaultValue={c?.email ?? ""} />
      </div>
      <div className="md:col-span-2">
        <label className="label">Limite de crédito (R$)</label>
        <input className="input" name="credit_limit" inputMode="decimal" defaultValue={c?.credit_limit ?? ""} />
      </div>
      <div className="md:col-span-6">
        <label className="label">Endereço</label>
        <input className="input" name="address" defaultValue={c?.address ?? ""} />
      </div>
      <div className="md:col-span-6">
        <label className="label">Observações</label>
        <textarea className="input" name="notes" rows={2} defaultValue={c?.notes ?? ""} />
      </div>
      <div className="flex items-center gap-3 md:col-span-6">
        <button className="btn-primary" disabled={pending}>Salvar cliente</button>
        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
        {state.ok && <p className="text-sm text-green-700">{state.ok}</p>}
      </div>
    </form>
  );
}

export function JobSiteForm({ customerId }: { customerId: string }) {
  const [state, action, pending] = useActionState<State, FormData>(addJobSite, {});
  return (
    <form action={action} className="card grid grid-cols-1 gap-3 md:grid-cols-6">
      <input type="hidden" name="customer_id" value={customerId} />
      <h3 className="font-semibold md:col-span-6">Nova obra</h3>
      <div className="md:col-span-2"><label className="label">Nome</label><input className="input" name="name" required placeholder="Ex.: Reforma cozinha" /></div>
      <div className="md:col-span-4"><label className="label">Endereço de entrega</label><input className="input" name="address" required /></div>
      <div className="md:col-span-2"><label className="label">Contato na obra</label><input className="input" name="contact_name" /></div>
      <div className="md:col-span-2"><label className="label">Telefone do contato</label><input className="input" name="contact_phone" inputMode="tel" /></div>
      <div className="flex items-end md:col-span-2"><button className="btn-secondary w-full" disabled={pending}>Adicionar obra</button></div>
      {state.error && <p className="text-sm text-red-700 md:col-span-6">{state.error}</p>}
      {state.ok && <p className="text-sm text-green-700 md:col-span-6">{state.ok}</p>}
    </form>
  );
}
