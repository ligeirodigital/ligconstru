import type { Metadata } from "next";
import Link from "next/link";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/units";
import { formatDate } from "@/lib/format";
import { STATUS_CLASS, STATUS_LABEL } from "@/lib/quotes";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Orçamentos" };

export default async function OrcamentosPage({ searchParams }: PageProps<"/orcamentos">) {
  const ctx = await getContext();
  const status = (await searchParams).status;
  const supabase = await createClient();
  let q = supabase.from("quotes")
    .select("id, number, created_at, valid_until, status, customer_name, customers(name), job_sites(name)")
    .eq("tenant_id", ctx.tenantId).order("created_at", { ascending: false }).limit(100);
  if (typeof status === "string" && STATUS_LABEL[status]) q = q.eq("status", status);
  const [{ data, error }, { data: totals }] = await Promise.all([
    q,
    supabase.from("quote_totals").select("quote_id, grand_total").eq("tenant_id", ctx.tenantId),
  ]);
  if (error) throw error;
  const totalOf = new Map((totals ?? []).map((t) => [t.quote_id, Number(t.grand_total)]));
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title="Orçamentos">
        <Link href="/orcamentos/novo" className="btn-primary">Novo orçamento</Link>
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="/orcamentos" className={`badge ${!status ? "ring-2 ring-brand-500" : ""}`}>Todos</Link>
        {Object.entries(STATUS_LABEL).map(([k, v]) => (
          <Link key={k} href={`/orcamentos?status=${k}`} className={`badge ${STATUS_CLASS[k]} ${status === k ? "ring-2 ring-brand-500" : ""}`}>{v}</Link>
        ))}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Obra</th><th>Validade</th><th>Situação</th><th className="text-right">Total</th></tr></thead>
          <tbody>
            {(data ?? []).map((o) => {
              const customer = (o.customers as unknown as { name: string } | null)?.name ?? o.customer_name;
              const expired = o.valid_until < today && ["rascunho", "enviado"].includes(o.status);
              const st = expired ? "expirado" : o.status;
              return (
                <tr key={o.id}>
                  <td><Link href={`/orcamentos/${o.id}`} className="font-medium hover:underline">#{o.number}</Link></td>
                  <td>{formatDate(o.created_at)}</td>
                  <td>{customer}</td>
                  <td className="text-stone-600">{(o.job_sites as unknown as { name: string } | null)?.name}</td>
                  <td>{formatDate(o.valid_until)}</td>
                  <td><span className={`badge ${STATUS_CLASS[st]}`}>{STATUS_LABEL[st]}</span></td>
                  <td className="text-right">{formatMoney(totalOf.get(o.id) ?? 0)}</td>
                </tr>
              );
            })}
            {!data?.length && <tr><td colSpan={7} className="py-8 text-center text-stone-500">Nenhum orçamento.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
