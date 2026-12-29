import type { Metadata } from "next";
import Link from "next/link";
import { can, getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { SESSION_SELECT, memberNames, openSession, type CashSession } from "@/lib/cash";
import { formatMoney } from "@/lib/units";
import { formatDateTime } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { OpenCashForm } from "./forms";
import { SessionDetail } from "./session-detail";

export const metadata: Metadata = { title: "Caixa" };

export default async function CaixaPage() {
  const ctx = await getContext();
  if (!can(ctx.role, "vendas")) return <PageHeader title="Caixa" subtitle="Seu papel não tem acesso ao caixa." />;
  const supabase = await createClient();
  const admin = can(ctx.role, "admin");
  let history = supabase.from("cash_sessions").select(SESSION_SELECT).eq("tenant_id", ctx.tenantId).order("opened_at", { ascending: false }).limit(30);
  if (!admin) history = history.eq("opened_by", ctx.userId);
  const [current, { data: stores }, { data: sessions }, names] = await Promise.all([
    openSession(ctx.tenantId, ctx.userId),
    supabase.from("stores").select("id, name").eq("tenant_id", ctx.tenantId).order("created_at"),
    history,
    memberNames(ctx.tenantId),
  ]);

  return (
    <>
      <PageHeader title="Caixa" subtitle={current ? `Caixa #${current.number}, aberto em ${formatDateTime(current.opened_at)}` : "Você não tem caixa aberto"}>
        {current && <Link href="/pdv" className="btn-primary">Ir para o PDV</Link>}
      </PageHeader>
      {current ? <SessionDetail session={current} editable /> : <OpenCashForm stores={stores ?? []} />}

      {!!sessions?.length && (
        <section className="mt-8">
          <h2 className="mb-2 font-semibold">{admin ? "Caixas da empresa" : "Meus caixas"}</h2>
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead><tr><th>Caixa</th><th>Operador</th><th>Abertura</th><th>Fechamento</th><th className="text-right">Diferença</th></tr></thead>
              <tbody>
                {(sessions as CashSession[]).map((s) => {
                  const d = Number(s.difference ?? 0);
                  return (
                    <tr key={s.id}>
                      <td><Link href={`/caixa/${s.id}`} className="font-medium hover:underline">#{s.number}</Link></td>
                      <td>{names.get(s.opened_by) ?? "—"}</td>
                      <td>{formatDateTime(s.opened_at)}</td>
                      <td>{s.closed_at ? formatDateTime(s.closed_at) : <span className="badge bg-green-50 text-green-700">Aberto</span>}</td>
                      <td className={`text-right tabular-nums ${d === 0 ? "" : "text-red-700"}`}>{s.closed_at ? formatMoney(d) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
