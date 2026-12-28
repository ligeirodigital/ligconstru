import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatMoney, formatQty } from "@/lib/units";
import { formatDate } from "@/lib/format";
import { STATUS_LABEL, whatsappLink } from "@/lib/quotes";
import { approve } from "./actions";

export const metadata: Metadata = { title: "Orçamento", robots: { index: false } };

interface PublicQuote {
  number: number; status: string; created_at: string; valid_until: string; customer_name: string | null;
  job_site: string | null; job_address: string | null; notes: string | null; discount_total: number; freight: number;
  company: string; store: string; store_address: string | null; store_phone: string | null;
  items: { description: string; unit_code: string; qty: number; unit_price: number; discount_pct: number; total: number; measure_note: string | null }[];
}

export default async function PublicQuotePage({ params, searchParams }: PageProps<"/o/[token]">) {
  const { token } = await params;
  const approved = (await searchParams).aprovado;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_public_quote", { p_token: token });
  if (!data) notFound();
  const q = data as PublicQuote;
  const itemsTotal = q.items.reduce((s, i) => s + Number(i.total), 0);
  const grand = itemsTotal - Number(q.discount_total) + Number(q.freight);
  const today = new Date().toISOString().slice(0, 10);
  const canApprove = ["rascunho", "enviado"].includes(q.status) && q.valid_until >= today;

  return (
    <main className="mx-auto max-w-2xl space-y-4 p-4">
      <header>
        <p className="text-lg font-bold">{q.company}</p>
        <p className="text-sm text-stone-600">{q.store}{q.store_address ? ` · ${q.store_address}` : ""}</p>
        {q.store_phone && (
          <a href={whatsappLink(q.store_phone, `Olá! Sobre o orçamento #${q.number}:`)} target="_blank" rel="noopener noreferrer"
            className="mt-1 inline-block text-sm font-medium text-green-700 underline">Falar com a loja no WhatsApp ({q.store_phone})</a>
        )}
      </header>
      <section className="card space-y-3">
        <div className="flex justify-between gap-2">
          <h1 className="text-xl font-semibold">Orçamento #{q.number}</h1>
          <span className="badge">{STATUS_LABEL[q.status] ?? q.status}</span>
        </div>
        <p className="text-sm text-stone-600">
          {q.customer_name}{q.job_site ? ` · Obra: ${q.job_site}` : ""} · válido até {formatDate(q.valid_until)}
        </p>
        <ul className="divide-y divide-stone-100">
          {q.items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-3 py-2 text-sm">
              <span>
                {formatQty(Number(i.qty))} {i.unit_code} · {i.description}
                {i.measure_note && <span className="block text-xs text-stone-500">Medida: {i.measure_note}</span>}
              </span>
              <span className="whitespace-nowrap font-medium">{formatMoney(Number(i.total))}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-stone-200 pt-2 text-sm">
          {Number(q.discount_total) > 0 && <p className="flex justify-between"><span>Desconto</span><span>- {formatMoney(Number(q.discount_total))}</span></p>}
          {Number(q.freight) > 0 && <p className="flex justify-between"><span>Frete</span><span>{formatMoney(Number(q.freight))}</span></p>}
          <p className="flex justify-between text-lg font-semibold"><span>Total</span><span>{formatMoney(grand)}</span></p>
        </div>
        {q.notes && <p className="text-sm">Obs.: {q.notes}</p>}
      </section>
      {approved === "1" && <p className="rounded-md bg-green-50 p-3 text-sm text-green-800">Orçamento aprovado! A loja vai entrar em contato.</p>}
      {approved === "0" && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">Não foi possível aprovar. Fale com a loja.</p>}
      {canApprove && (
        <form action={approve}>
          <input type="hidden" name="token" value={token} />
          <button className="btn-primary w-full py-3 text-base">Aprovar orçamento</button>
        </form>
      )}
    </main>
  );
}
