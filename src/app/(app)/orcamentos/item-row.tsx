"use client";

import { useActionState, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { formatMoney, formatQty } from "@/lib/units";
import { removeItem, updateItem, type State } from "./actions";

export interface QuoteItemView {
  id: string; description: string; measure_note: string | null; qty: number; unit_code: string;
  unit_price: number; discount_pct: number; total: number;
}

export function ItemRow({ item, index, quoteId, editable }: { item: QuoteItemView; index: number; quoteId: string; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState<State, FormData>(async (prev, fd) => {
    const r = await updateItem(prev, fd);
    if (r.ok) setEditing(false);
    return r;
  }, {});

  if (editing) {
    return (
      <tr className="bg-brand-50/40">
        <td>{index + 1}</td>
        <td colSpan={6}>
          <form action={action} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="item_id" value={item.id} />
            <input type="hidden" name="quote_id" value={quoteId} />
            <span className="w-full text-sm font-medium">{item.description}</span>
            <div><label className="label">Qtd. ({item.unit_code})</label><input className="input w-28" name="qty" inputMode="decimal" defaultValue={String(item.qty).replace(".", ",")} /></div>
            <div><label className="label">Preço un.</label><input className="input w-32" name="unit_price" inputMode="decimal" defaultValue={String(item.unit_price).replace(".", ",")} /></div>
            <div><label className="label">Desc. %</label><input className="input w-24" name="discount_pct" inputMode="decimal" defaultValue={String(item.discount_pct).replace(".", ",")} /></div>
            <button className="btn-primary" disabled={pending}>Salvar</button>
            <button type="button" className="btn-secondary" onClick={() => setEditing(false)}>Cancelar</button>
            {state.error && <p className="w-full text-sm text-red-700">{state.error}</p>}
          </form>
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td>{index + 1}</td>
      <td>{item.description}{item.measure_note && <span className="block text-xs text-stone-500">Medida: {item.measure_note}</span>}</td>
      <td className="text-right whitespace-nowrap">{formatQty(item.qty)} {item.unit_code}</td>
      <td className="text-right">{formatMoney(item.unit_price)}</td>
      <td className="text-right">{item.discount_pct ? `${formatQty(item.discount_pct)}%` : ""}</td>
      <td className="text-right font-medium">{formatMoney(item.total)}</td>
      <td className="no-print text-right whitespace-nowrap">
        {editable && (
          <>
            <button type="button" className="btn-secondary px-2 py-1" onClick={() => setEditing(true)} aria-label="Editar item"><Pencil size={14} /></button>
            <form action={removeItem} className="inline" onSubmit={(e) => { if (!confirm("Remover este item?")) e.preventDefault(); }}>
              <input type="hidden" name="item_id" value={item.id} />
              <input type="hidden" name="quote_id" value={quoteId} />
              <button className="btn-danger px-2 py-1" aria-label="Remover item"><Trash2 size={14} /></button>
            </form>
          </>
        )}
      </td>
    </tr>
  );
}
