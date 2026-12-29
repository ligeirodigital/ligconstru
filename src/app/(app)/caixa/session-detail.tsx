import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { CashSession, CashSummary } from "@/lib/cash";
import { METHOD_LABEL, type PaymentMethod } from "@/lib/pdv";
import { formatMoney } from "@/lib/units";
import { formatDateTime } from "@/lib/format";
import { CloseCashForm, MovementForm } from "./forms";

const KIND_LABEL: Record<string, string> = { sangria: "Sangria", suprimento: "Suprimento", estorno: "Devolução ao cliente" };

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <p className={`flex justify-between gap-4 ${strong ? "border-t border-stone-200 pt-1 font-semibold" : ""}`}><span>{label}</span><span className="tabular-nums">{value}</span></p>;
}

/** Conferência de um caixa: gaveta, formas de pagamento, movimentos e, se aberto, sangria e fechamento. */
export async function SessionDetail({ session, editable }: { session: CashSession; editable: boolean }) {
  const supabase = await createClient();
  const [{ data: sum, error }, { data: movements }] = await Promise.all([
    supabase.rpc("cash_summary", { p_session: session.id }),
    supabase.from("cash_movements").select("id, kind, amount, reason, created_at, sale_id").eq("session_id", session.id).order("created_at"),
  ]);
  if (error) throw error;
  const s = sum as CashSummary;
  const diff = Number(session.difference ?? 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-1 text-sm">
          <h2 className="mb-2 text-base font-semibold">Dinheiro na gaveta</h2>
          <Row label="Fundo de troco" value={formatMoney(Number(session.opening_amount))} />
          <Row label="Vendas em dinheiro" value={formatMoney(s.cash_sales)} />
          {!!s.movements.suprimento && <Row label="Suprimentos" value={formatMoney(s.movements.suprimento)} />}
          {!!s.movements.sangria && <Row label="Sangrias" value={`- ${formatMoney(s.movements.sangria)}`} />}
          {!!s.movements.estorno && <Row label="Devoluções a clientes" value={`- ${formatMoney(s.movements.estorno)}`} />}
          <Row strong label="Esperado na gaveta" value={formatMoney(Number(session.expected_cash ?? s.expected))} />
          {session.closed_at && (
            <>
              <Row label="Contado" value={formatMoney(Number(session.counted_cash))} />
              <p className={`flex justify-between font-semibold ${diff === 0 ? "text-green-700" : "text-red-700"}`}>
                <span>{diff === 0 ? "Confere" : diff > 0 ? "Sobra" : "Falta"}</span><span className="tabular-nums">{formatMoney(Math.abs(diff))}</span>
              </p>
              {session.notes && <p className="pt-2 text-stone-600">Obs.: {session.notes}</p>}
            </>
          )}
        </section>

        <section className="card space-y-1 text-sm">
          <h2 className="mb-2 text-base font-semibold">Vendas por forma de pagamento</h2>
          {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => <Row key={m} label={METHOD_LABEL[m]} value={formatMoney(s.by_method[m] ?? 0)} />)}
          <Row strong label={`Total (${s.sales_count} ${s.sales_count === 1 ? "venda" : "vendas"})`} value={formatMoney(s.sales_total)} />
          {s.cancelled_count > 0 && <p className="pt-2 text-stone-600">{s.cancelled_count} {s.cancelled_count === 1 ? "venda cancelada" : "vendas canceladas"}, fora deste total.</p>}
        </section>
      </div>

      {editable && !session.closed_at && (
        <div className="no-print grid items-start gap-6 lg:grid-cols-2">
          <MovementForm sessionId={session.id} />
          <CloseCashForm sessionId={session.id} expected={s.expected} />
        </div>
      )}

      {!!movements?.length && (
        <section>
          <h2 className="mb-2 font-semibold">Movimentos</h2>
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead><tr><th>Hora</th><th>Tipo</th><th>Motivo</th><th className="text-right">Valor</th></tr></thead>
              <tbody>
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td>{formatDateTime(m.created_at)}</td>
                    <td>{KIND_LABEL[m.kind]}</td>
                    <td>{m.sale_id ? <Link className="hover:underline" href={`/vendas/${m.sale_id}`}>{m.reason}</Link> : m.reason}</td>
                    <td className={`text-right tabular-nums ${m.kind === "suprimento" ? "text-green-700" : "text-red-700"}`}>{m.kind === "suprimento" ? "+" : "-"} {formatMoney(Number(m.amount))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
