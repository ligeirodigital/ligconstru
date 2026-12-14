"use client";

import { useActionState } from "react";
import { updateTotals, type State } from "./actions";

export function TotalsForm({ quoteId, discount, freight, notes, disabled }: { quoteId: string; discount: number; freight: number; notes: string | null; disabled: boolean }) {
  const [state, action, pending] = useActionState<State, FormData>(updateTotals, {});
  return (
    <form action={action} className="no-print card grid grid-cols-1 gap-3 md:grid-cols-4">
      <input type="hidden" name="quote_id" value={quoteId} />
      <fieldset disabled={disabled} className="contents">
        <div><label className="label">Desconto geral (R$)</label><input className="input" name="discount_total" inputMode="decimal" defaultValue={discount || ""} /></div>
        <div><label className="label">Frete (R$)</label><input className="input" name="freight" inputMode="decimal" defaultValue={freight || ""} /></div>
        <div className="md:col-span-2"><label className="label">Observações</label><input className="input" name="notes" defaultValue={notes ?? ""} placeholder="Ex.: entrega na sexta pela manhã" /></div>
        <div className="flex items-center gap-3 md:col-span-4">
          <button className="btn-secondary" disabled={pending}>Salvar valores</button>
          {state.error && <p className="text-sm text-red-700">{state.error}</p>}
          {state.ok && <p className="text-sm text-green-700">{state.ok}</p>}
        </div>
      </fieldset>
    </form>
  );
}
