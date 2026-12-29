"use client";

import { useActionState, useRef, useState } from "react";
import { formatMoney } from "@/lib/units";
import { money } from "@/lib/pdv";
import { parseDecimal } from "@/lib/format";
import { addCashMovement, closeCash, openCash, type CashState } from "./actions";

function Msg({ s }: { s: CashState }) {
  if (s.error) return <p role="alert" className="text-sm text-red-700">{s.error}</p>;
  if (s.ok) return <p className="text-sm text-green-700">{s.ok}</p>;
  return null;
}

export function OpenCashForm({ stores }: { stores: { id: string; name: string }[] }) {
  const [s, action, pending] = useActionState<CashState, FormData>(openCash, {});
  return (
    <form action={action} className="card max-w-md space-y-4">
      <div>
        <h2 className="font-semibold">Abrir caixa</h2>
        <p className="text-sm text-stone-600">Conte o dinheiro que está na gaveta para troco antes de começar a vender.</p>
      </div>
      {stores.length > 1 ? (
        <div>
          <label className="label" htmlFor="store_id">Loja</label>
          <select className="input" id="store_id" name="store_id">{stores.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        </div>
      ) : <input type="hidden" name="store_id" value={stores[0]?.id ?? ""} />}
      <div>
        <label className="label" htmlFor="amount">Fundo de troco (R$)</label>
        <input className="input" id="amount" name="amount" inputMode="decimal" placeholder="0,00" autoFocus />
      </div>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Abrindo..." : "Abrir caixa"}</button>
      <Msg s={s} />
    </form>
  );
}

export function MovementForm({ sessionId }: { sessionId: string }) {
  // a mesma chave vale até o registro dar certo: repetir após falha de rede não registra duas vezes
  const key = useRef<string | null>(null);
  const [s, action, pending] = useActionState<CashState, FormData>(async (prev, form) => {
    key.current ??= crypto.randomUUID();
    form.set("key", key.current);
    const result = await addCashMovement(prev, form);
    key.current = null;
    return result;
  }, {});
  return (
    <form action={action} className="card space-y-3">
      <h2 className="font-semibold">Sangria ou suprimento</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="kind">Tipo</label>
          <select className="input" id="kind" name="kind">
            <option value="sangria">Sangria (retirar dinheiro)</option>
            <option value="suprimento">Suprimento (colocar dinheiro)</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="mov-amount">Valor (R$)</label>
          <input className="input" id="mov-amount" name="amount" inputMode="decimal" required />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="reason">Motivo</label>
        <input className="input" id="reason" name="reason" placeholder="Ex.: depósito no banco, troco" />
      </div>
      <input type="hidden" name="session_id" value={sessionId} />
      <div className="flex items-center gap-3"><button className="btn-secondary" disabled={pending}>Registrar</button><Msg s={s} /></div>
    </form>
  );
}

export function CloseCashForm({ sessionId, expected }: { sessionId: string; expected: number }) {
  const [s, action, pending] = useActionState<CashState, FormData>(closeCash, {});
  const [counted, setCounted] = useState("");
  const value = parseDecimal(counted);
  const diff = value >= 0 ? money(value - expected) : null;
  return (
    <form action={action} className="card space-y-3">
      <div>
        <h2 className="font-semibold">Fechar caixa</h2>
        <p className="text-sm text-stone-600">Conte só o dinheiro da gaveta. Depois de fechado, o caixa não pode ser reaberto.</p>
      </div>
      <div>
        <label className="label" htmlFor="counted">Dinheiro contado (R$)</label>
        <input className="input" id="counted" name="counted" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} required />
      </div>
      {diff !== null && (
        <p className={`text-sm font-medium ${diff === 0 ? "text-green-700" : "text-amber-800"}`}>
          {diff === 0 ? "Confere com o esperado." : diff > 0 ? `Sobrando ${formatMoney(diff)}.` : `Faltando ${formatMoney(-diff)}.`}
        </p>
      )}
      <div>
        <label className="label" htmlFor="notes">Observação</label>
        <input className="input" id="notes" name="notes" />
      </div>
      <input type="hidden" name="session_id" value={sessionId} />
      <div className="flex items-center gap-3"><button className="btn-primary" disabled={pending}>Fechar caixa</button><Msg s={s} /></div>
    </form>
  );
}
