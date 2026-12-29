import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { can, getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { openSession } from "@/lib/cash";
import { listLocations } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { OpenCashForm } from "../caixa/forms";
import { Pdv, type QuoteSale } from "./pdv";

export const metadata: Metadata = { title: "PDV" };

async function loadQuote(id: string, tenantId: string): Promise<QuoteSale | null> {
  const supabase = await createClient();
  const [{ data: q }, { data: items }] = await Promise.all([
    supabase.from("quotes").select("id, number, status, discount_total, freight, customer_name, customers(name)").eq("id", id).eq("tenant_id", tenantId).maybeSingle(),
    supabase.from("quote_items").select("id, description, unit_code, qty, unit_price, discount_pct, total").eq("quote_id", id).order("position"),
  ]);
  if (!q || !["rascunho", "enviado", "aprovado"].includes(q.status) || !items?.length) return null;
  return {
    id: q.id,
    number: Number(q.number),
    customer: (q.customers as unknown as { name: string } | null)?.name ?? q.customer_name ?? "Cliente",
    discount: Number(q.discount_total),
    freight: Number(q.freight),
    items: items.map((i) => ({ id: i.id, name: i.description, code: i.unit_code, qty: Number(i.qty), price: Number(i.unit_price), discountPct: Number(i.discount_pct), total: Number(i.total) })),
  };
}

export default async function PdvPage({ searchParams }: PageProps<"/pdv">) {
  const ctx = await getContext();
  if (!can(ctx.role, "vendas")) return <PageHeader title="PDV" subtitle="Seu papel não tem acesso às vendas." />;
  const param = (await searchParams).orcamento;
  const quoteId = typeof param === "string" ? param : null;
  const supabase = await createClient();
  const [session, { data: stores }, locations, quote] = await Promise.all([
    openSession(ctx.tenantId, ctx.userId),
    supabase.from("stores").select("id, name, pix_key, pix_name, pix_city").eq("tenant_id", ctx.tenantId).order("created_at"),
    listLocations(ctx.tenantId),
    quoteId ? loadQuote(quoteId, ctx.tenantId) : null,
  ]);

  if (!session) {
    return (
      <>
        <PageHeader title="PDV" subtitle="Abra o seu caixa para começar a vender" />
        <OpenCashForm stores={stores ?? []} />
      </>
    );
  }
  if (quoteId && !quote) {
    // já vendido (inclusive logo após finalizar, quando a página recarrega): mostra o cupom, com o troco
    const { data: sale } = await supabase.from("sales").select("id").eq("quote_id", quoteId).eq("status", "concluida").maybeSingle();
    if (sale) redirect(`/vendas/${sale.id}`);
    return (
      <PageHeader title="PDV" subtitle="Este orçamento não está aberto ou não tem itens.">
        <Link className="btn-secondary" href="/pdv">Nova venda</Link>
      </PageHeader>
    );
  }
  const store = stores?.find((s) => s.id === session.store_id);
  const locs = locations.filter((l) => l.store_id === session.store_id);
  if (!locs.length) return <PageHeader title="PDV" subtitle="Reative um local de estoque desta loja em Configurações para vender." />;

  return (
    <Pdv
      key={quote?.id ?? "balcao"}
      tenantId={ctx.tenantId}
      session={{ id: session.id, number: session.number }}
      locations={locs.map((l) => ({ id: l.id, name: l.name }))}
      defaultLocation={(locs.find((l) => l.name === "Loja") ?? locs[0]).id}
      pix={store?.pix_key ? { key: store.pix_key, name: store.pix_name || ctx.tenantName, city: store.pix_city || "" } : null}
      quote={quote}
    />
  );
}
