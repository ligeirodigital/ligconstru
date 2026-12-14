"use client";

import { useActionState, useState } from "react";
import { createQuote, type State } from "../actions";

interface C { id: string; name: string; phone: string | null; job_sites: { id: string; name: string }[] }

export function NewQuoteForm({ customers, defaultCustomer }: { customers: C[]; defaultCustomer?: string }) {
  const [state, action, pending] = useActionState<State, FormData>(createQuote, {});
  const [cid, setCid] = useState(defaultCustomer ?? "");
  const c = customers.find((x) => x.id === cid);
  return (
    <form action={action} className="card grid max-w-3xl grid-cols-1 gap-4 md:grid-cols-2">
      <div className="md:col-span-2">
        <label className="label">Cliente cadastrado</label>
        <select className="input" name="customer_id" value={cid} onChange={(e) => setCid(e.target.value)}>
          <option value="">Cliente de balcão (sem cadastro)</option>
          {customers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </div>
      {c ? (
        <div className="md:col-span-2">
          <label className="label">Obra</label>
          <select className="input" name="job_site_id">
            <option value="">Sem obra / retirada na loja</option>
            {c.job_sites.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
        </div>
      ) : (
        <>
          <div><label className="label">Nome do cliente</label><input className="input" name="customer_name" /></div>
          <div><label className="label">WhatsApp</label><input className="input" name="customer_phone" inputMode="tel" /></div>
        </>
      )}
      <div>
        <label className="label">Validade (dias)</label>
        <input className="input" name="valid_days" type="number" min={1} max={90} defaultValue={7} />
      </div>
      <div className="flex items-end gap-3 md:col-span-2">
        <button className="btn-primary" disabled={pending}>Criar orçamento</button>
        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      </div>
    </form>
  );
}
