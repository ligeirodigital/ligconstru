import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_SELECT, normalizeProduct } from "@/lib/queries";
import { formatMoney, formatQty } from "@/lib/units";
import { formatDate } from "@/lib/format";
import { STATUS_CLASS, STATUS_LABEL, whatsappLink } from "@/lib/quotes";
import { ItemForm, type ItemProduct } from "../item-form";
import { TotalsForm } from "../totals-form";
import { PrintButton } from "../print-button";
import { duplicateQuote, setStatus } from "../actions";
import { ItemRow } from "../item-row";
import { Copy, ExternalLink, MessageCircle } from "lucide-react";

export const metadata: Metadata = { title: "Orçamento" };

/** Carrega o catálogo à parte para o orçamento aparecer antes. */
async function AddItem({ quoteId, tenantId }: { quoteId: string; tenantId: string }) {
  const supabase = await createClient();
  const { data: pdata } = await supabase.from("products").select(PRODUCT_SELECT).eq("tenant_id", tenantId).eq("active", true).order("name");
  const products: ItemProduct[] = (pdata ?? []).map(normalizeProduct).filter((p) => p !== null).map((p) => ({
    id: p.id,
    label: `${p.sku} · ${p.name}`,
    baseCode: p.base_unit?.code ?? "",
    baseKind: p.base_unit?.kind ?? "contagem",
    price: p.sale_price,
    lossPct: p.loss_pct,
    units: (p.product_units ?? []).filter((u) => u.sellable).map((u) => ({ id: u.unit_id, code: u.units.code, factor: u.factor, allowFraction: u.allow_fraction })),
  }));
  return <ItemForm quoteId={quoteId} products={products} />;
}

export default async function OrcamentoPage({ params }: PageProps<"/orcamentos/[id]">) {
  const { id } = await params;
  const ctx = await getContext();
  const supabase = await createClient();
  const [{ data: q }, { data: items }, { data: tot }] = await Promise.all([
    supabase.from("quotes").select("*, customers(name, phone, document), job_sites(name, address), stores(name, address, phone)").eq("id", id).maybeSingle(),
    supabase.from("quote_items").select("*").eq("quote_id", id).order("position"),
    supabase.from("quote_totals").select("items_total, grand_total").eq("quote_id", id).maybeSingle(),
  ]);
  if (!q) notFound();

  const customer = q.customers as { name: string; phone: string | null; document: string | null } | null;
  const job = q.job_sites as { name: string; address: string } | null;
  const store = q.stores as { name: string; address: string | null; phone: string | null };
  const customerName = customer?.name ?? q.customer_name ?? "Cliente";
  const phone = customer?.phone ?? q.customer_phone;
  const today = new Date().toISOString().slice(0, 10);
  const status: string = q.valid_until < today && ["rascunho", "enviado"].includes(q.status) ? "expirado" : q.status;
  const editable = ["rascunho", "enviado"].includes(status);
  const grand = Number(tot?.grand_total ?? 0);

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const publicUrl = `${origin}/o/${q.share_token}`;
  const waText = [
    `Olá, ${customerName.split(" ")[0]}! Segue o orçamento #${q.number} da ${ctx.tenantName}:`,
    ...(items ?? []).map((i) => `• ${formatQty(Number(i.qty))} ${i.unit_code} ${i.description}: ${formatMoney(Number(i.total))}`),
    `Total: ${formatMoney(grand)} (válido até ${formatDate(q.valid_until)})`,
    `Ver e aprovar: ${publicUrl}`,
  ].join("\n");

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/orcamentos" className="text-sm text-stone-600 hover:underline">← Orçamentos</Link>
          <span className={`badge ${STATUS_CLASS[status]}`}>{STATUS_LABEL[status]}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={whatsappLink(phone, waText)} target="_blank" rel="noopener noreferrer" className="btn-primary"><MessageCircle size={16} /> Enviar no WhatsApp</a>
          <a href={publicUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary"><ExternalLink size={16} /> Link do cliente</a>
          <PrintButton />
          <form action={duplicateQuote}>
            <input type="hidden" name="quote_id" value={q.id} />
            <button className="btn-secondary"><Copy size={16} /> Duplicar</button>
          </form>
          {(["enviado", "aprovado", "recusado", "rascunho"] as const).filter((s) => s !== status).map((s) => (
            <form key={s} action={setStatus}>
              <input type="hidden" name="quote_id" value={q.id} />
              <input type="hidden" name="status" value={s} />
              <button className="btn-secondary">{s === "rascunho" ? "Reabrir" : `Marcar ${STATUS_LABEL[s].toLowerCase()}`}</button>
            </form>
          ))}
        </div>
      </div>

      <section className="card">
        <div className="flex flex-wrap justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Orçamento #{q.number}</h1>
            <p className="text-sm text-stone-600">{ctx.tenantName} · {store.name}{store.address ? ` · ${store.address}` : ""}{store.phone ? ` · ${store.phone}` : ""}</p>
          </div>
          <div className="text-right text-sm">
            <p>Emitido em {formatDate(q.created_at)}</p>
            <p>Válido até <strong>{formatDate(q.valid_until)}</strong></p>
          </div>
        </div>
        <div className="mt-4 grid gap-2 text-sm md:grid-cols-2">
          <p><span className="text-stone-500">Cliente:</span> {customerName}{customer?.document ? ` · ${customer.document}` : ""}{phone ? ` · ${phone}` : ""}</p>
          {job && <p><span className="text-stone-500">Obra:</span> {job.name} · {job.address}</p>}
        </div>

        <table className="table mt-4">
          <thead><tr><th>#</th><th>Produto</th><th className="text-right">Qtd.</th><th className="text-right">Preço un.</th><th className="text-right">Desc.</th><th className="text-right">Total</th><th className="no-print" /></tr></thead>
          <tbody>
            {(items ?? []).map((i, idx) => (
              <ItemRow key={i.id} index={idx} quoteId={q.id} editable={editable} item={{
                id: i.id, description: i.description, measure_note: i.measure_note, qty: Number(i.qty), unit_code: i.unit_code,
                unit_price: Number(i.unit_price), discount_pct: Number(i.discount_pct), total: Number(i.total),
              }} />
            ))}
            {!items?.length && <tr><td colSpan={7} className="py-6 text-center text-stone-500">Adicione itens abaixo.</td></tr>}
          </tbody>
        </table>
        <div className="mt-4 ml-auto max-w-xs space-y-1 text-sm">
          <p className="flex justify-between"><span>Itens</span><span>{formatMoney(Number(tot?.items_total ?? 0))}</span></p>
          {Number(q.discount_total) > 0 && <p className="flex justify-between"><span>Desconto</span><span>- {formatMoney(Number(q.discount_total))}</span></p>}
          {Number(q.freight) > 0 && <p className="flex justify-between"><span>Frete</span><span>{formatMoney(Number(q.freight))}</span></p>}
          <p className="flex justify-between border-t border-stone-200 pt-1 text-base font-semibold"><span>Total</span><span>{formatMoney(grand)}</span></p>
        </div>
        {q.notes && <p className="mt-4 text-sm text-stone-700">Obs.: {q.notes}</p>}
      </section>

      {editable && (
        <div className="no-print space-y-4">
          <Suspense fallback={<div className="h-40 animate-pulse rounded-lg bg-stone-200" aria-busy="true" />}>
            <AddItem quoteId={q.id} tenantId={ctx.tenantId} />
          </Suspense>
          <TotalsForm quoteId={q.id} discount={Number(q.discount_total)} freight={Number(q.freight)} notes={q.notes} disabled={!editable} />
        </div>
      )}
    </div>
  );
}
