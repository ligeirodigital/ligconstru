"use client";

import { useActionState, useState } from "react";
import type { Location } from "@/lib/types";
import { addMovement, transfer, type StockState } from "./actions";

export interface ProductOption {
  id: string;
  label: string;
  units: { id: string; code: string }[];
}

function ProductUnitPicker({ products, defaultProduct }: { products: ProductOption[]; defaultProduct?: string }) {
  const [pid, setPid] = useState(defaultProduct ?? "");
  const p = products.find((x) => x.id === pid);
  return (
    <>
      <div className="md:col-span-2">
        <label className="label">Produto</label>
        <select className="input" name="product_id" value={pid} onChange={(e) => setPid(e.target.value)} required>
          <option value="">Escolha...</option>
          {products.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label">Unidade</label>
        <select className="input" name="unit_id" key={pid} required>
          {(p?.units ?? []).map((u) => <option key={u.id} value={u.id}>{u.code}</option>)}
        </select>
      </div>
    </>
  );
}

export function MovementForm({ products, locations, defaultProduct }: { products: ProductOption[]; locations: Location[]; defaultProduct?: string }) {
  const [state, action, pending] = useActionState<StockState, FormData>(addMovement, {});
  return (
    <form action={action} className="card grid grid-cols-1 gap-3 md:grid-cols-6">
      <h2 className="font-semibold md:col-span-6">Entrada, saída ou ajuste</h2>
      <ProductUnitPicker products={products} defaultProduct={defaultProduct} />
      <div>
        <label className="label">Tipo</label>
        <select className="input" name="kind">
          <option value="entrada">Entrada</option>
          <option value="saida">Saída</option>
          <option value="ajuste">Ajuste (+/-)</option>
        </select>
      </div>
      <div>
        <label className="label">Quantidade</label>
        <input className="input" name="qty" inputMode="decimal" required />
      </div>
      <div>
        <label className="label">Local</label>
        <select className="input" name="location_id">
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </div>
      <div className="md:col-span-4">
        <label className="label">Observação</label>
        <input className="input" name="note" placeholder="Ex.: NF 1234 do fornecedor" />
      </div>
      <div className="flex items-end">
        <button className="btn-primary w-full" disabled={pending}>Registrar</button>
      </div>
      {state.error && <p className="text-sm text-red-700 md:col-span-6">{state.error}</p>}
      {state.ok && <p className="text-sm text-green-700 md:col-span-6">{state.ok}</p>}
    </form>
  );
}

export function TransferForm({ products, locations, defaultProduct }: { products: ProductOption[]; locations: Location[]; defaultProduct?: string }) {
  const [state, action, pending] = useActionState<StockState, FormData>(transfer, {});
  return (
    <form action={action} className="card grid grid-cols-1 gap-3 md:grid-cols-6">
      <h2 className="font-semibold md:col-span-6">Transferir entre locais</h2>
      <ProductUnitPicker products={products} defaultProduct={defaultProduct} />
      <div>
        <label className="label">Quantidade</label>
        <input className="input" name="qty" inputMode="decimal" required />
      </div>
      <div>
        <label className="label">De</label>
        <select className="input" name="from">{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      </div>
      <div>
        <label className="label">Para</label>
        <select className="input" name="to" defaultValue={locations[1]?.id}>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
      </div>
      <div className="flex items-end md:col-span-6">
        <button className="btn-secondary" disabled={pending}>Transferir</button>
      </div>
      {state.error && <p className="text-sm text-red-700 md:col-span-6">{state.error}</p>}
      {state.ok && <p className="text-sm text-green-700 md:col-span-6">{state.ok}</p>}
    </form>
  );
}
