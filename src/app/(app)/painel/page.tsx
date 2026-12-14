import type { Metadata } from "next";
import Link from "next/link";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { stockByProduct } from "@/lib/queries";
import { formatMoney } from "@/lib/units";

export const metadata: Metadata = { title: "Painel" };

export default async function PainelPage() {
  const ctx = await getContext();
  const supabase = await createClient();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const [{ data: quotes }, { data: totals }, { data: products }, stock] = await Promise.all([
    supabase.from("quotes").select("id, status, created_at").eq("tenant_id", ctx.tenantId).gte("created_at", monthStart),
    supabase.from("quote_totals").select("quote_id, grand_total").eq("tenant_id", ctx.tenantId),
    supabase.from("products").select("id, name, min_stock").eq("tenant_id", ctx.tenantId).eq("active", true).gt("min_stock", 0),
    stockByProduct(ctx.tenantId),
  ]);
  const total = new Map((totals ?? []).map((t) => [t.quote_id, Number(t.grand_total)]));
  const open = (quotes ?? []).filter((q) => ["rascunho", "enviado"].includes(q.status));
  const approved = (quotes ?? []).filter((q) => ["aprovado", "convertido"].includes(q.status));
  const sum = (arr: { id: string }[]) => arr.reduce((s, q) => s + (total.get(q.id) ?? 0), 0);
  const low = (products ?? []).filter((p) => (stock.get(p.id) ?? 0) < Number(p.min_stock));
  const conv = quotes?.length ? Math.round((approved.length / quotes.length) * 100) : 0;

  const cards = [
    { label: "Orçamentos em aberto no mês", value: String(open.length), sub: formatMoney(sum(open)), href: "/orcamentos?status=enviado" },
    { label: "Aprovados no mês", value: String(approved.length), sub: formatMoney(sum(approved)), href: "/orcamentos?status=aprovado" },
    { label: "Conversão do mês", value: `${conv}%`, sub: `${quotes?.length ?? 0} orçamentos`, href: "/orcamentos" },
    { label: "Abaixo do mínimo", value: String(low.length), sub: "produtos", href: "/estoque" },
  ];
  return (
    <>
      <h1 className="mb-6 text-2xl font-semibold">Olá! Resumo de {ctx.tenantName}</h1>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="card hover:border-brand-500">
            <p className="text-sm text-stone-600">{c.label}</p>
            <p className="mt-1 text-3xl font-semibold">{c.value}</p>
            <p className="text-sm text-stone-500">{c.sub}</p>
          </Link>
        ))}
      </div>
      {low.length > 0 && (
        <div className="card mt-6">
          <h2 className="mb-2 font-semibold">Repor estoque</h2>
          <ul className="list-inside list-disc text-sm">{low.slice(0, 10).map((p) => <li key={p.id}>{p.name}</li>)}</ul>
        </div>
      )}
      <div className="mt-6 flex gap-2">
        <Link href="/orcamentos/novo" className="btn-primary">Novo orçamento</Link>
        <Link href="/produtos/novo" className="btn-secondary">Cadastrar produto</Link>
      </div>
    </>
  );
}
