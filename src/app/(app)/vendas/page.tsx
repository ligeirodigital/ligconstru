import type { Metadata } from "next";
import Link from "next/link";
import { can, getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { memberNames } from "@/lib/cash";
import { METHOD_LABEL, money, type PaymentMethod } from "@/lib/pdv";
import { formatMoney } from "@/lib/units";
import { dayRangeBR, formatDateTime, todayBR } from "@/lib/format";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Vendas" };

const MAX = 1000;

export default async function VendasPage({ searchParams }: PageProps<"/vendas">) {
  const ctx = await getContext();
  if (!can(ctx.role, "vendas")) return <PageHeader title="Vendas" subtitle="Seu papel não tem acesso às vendas." />;
  const param = (await searchParams).dia;
  const day = typeof param === "string" && /^\d{4}-\d{2}-\d{2}$/.test(param) && !Number.isNaN(Date.parse(param)) ? param : todayBR();
  const [from, to] = dayRangeBR(day);
  const supabase = await createClient();
  const [{ data, count, error }, names] = await Promise.all([
    supabase.from("sales").select("id, number, created_at, total, status, seller_id, customer_name, customers(name), sale_payments(method)", { count: "exact" })
      .eq("tenant_id", ctx.tenantId).gte("created_at", from).lt("created_at", to).order("number", { ascending: false }).limit(MAX),
    memberNames(ctx.tenantId),
  ]);
  if (error) throw error;
  const sales = data ?? [];
  const valid = sales.filter((s) => s.status === "concluida");
  const total = money(valid.reduce((a, s) => a + Number(s.total), 0));

  return (
    <>
      <PageHeader title="Vendas" subtitle="Vendas feitas no PDV">
        <Link href="/pdv" className="btn-primary">Nova venda</Link>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <form className="flex items-end gap-2">
          <div><label className="label" htmlFor="dia">Dia</label><input className="input" type="date" id="dia" name="dia" defaultValue={day} key={day} /></div>
          <button className="btn-secondary">Ver</button>
        </form>
        <p className="text-sm text-stone-600">
          {valid.length} {valid.length === 1 ? "venda" : "vendas"} · <strong className="text-stone-900">{formatMoney(total)}</strong>
          {valid.length > 0 && ` · média de ${formatMoney(total / valid.length)}`}
        </p>
      </div>
      {(count ?? 0) > MAX && <p className="mb-2 text-sm text-amber-800">Mostrando e somando só as últimas {MAX} de {count} vendas do dia.</p>}
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Venda</th><th>Horário</th><th>Cliente</th><th>Vendedor</th><th>Pagamento</th><th className="text-right">Total</th></tr></thead>
          <tbody>
            {sales.map((s) => (
              <tr key={s.id} className={s.status === "cancelada" ? "text-stone-400" : ""}>
                <td><Link href={`/vendas/${s.id}`} className="font-medium hover:underline">#{s.number}</Link>{s.status === "cancelada" && <span className="badge ml-2 bg-red-50 text-red-700">Cancelada</span>}</td>
                <td>{formatDateTime(s.created_at)}</td>
                <td>{(s.customers as unknown as { name: string } | null)?.name ?? s.customer_name ?? "Consumidor"}</td>
                <td>{names.get(s.seller_id) ?? "—"}</td>
                <td>{[...new Set(s.sale_payments.map((p) => METHOD_LABEL[p.method as PaymentMethod]))].join(", ")}</td>
                <td className={`text-right tabular-nums ${s.status === "cancelada" ? "line-through" : ""}`}>{formatMoney(Number(s.total))}</td>
              </tr>
            ))}
            {!sales.length && <tr><td colSpan={6} className="py-8 text-center text-stone-500">Nenhuma venda neste dia.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
