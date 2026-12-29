"use client";

import { useActionState, useState } from "react";
import { cancelSale, type CancelState } from "./actions";

export function CancelForm({ saleId, cash }: { saleId: string; cash: string | null }) {
  const [open, setOpen] = useState(false);
  const [s, action, pending] = useActionState<CancelState, FormData>(cancelSale, {});
  if (!open) return <button type="button" className="btn-danger" onClick={() => setOpen(true)}>Cancelar venda</button>;
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">Cancelar venda</h2>
      <p className="text-sm text-stone-600">
        O estoque volta para o local de origem{cash ? ` e ${cash} em dinheiro sai do caixa` : ""}. Pix e cartão precisam ser devolvidos no app do banco ou na maquininha.
      </p>
      <input type="hidden" name="sale_id" value={saleId} />
      <div>
        <label className="label" htmlFor="reason">Motivo</label>
        <input className="input" id="reason" name="reason" required autoFocus />
      </div>
      <div className="flex gap-2">
        <button className="btn-primary" disabled={pending}>Confirmar cancelamento</button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Voltar</button>
      </div>
      {s.error && <p role="alert" className="text-sm text-red-700">{s.error}</p>}
    </form>
  );
}
