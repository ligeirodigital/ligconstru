import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can, getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { memberNames } from "@/lib/cash";
import { METHOD_LABEL, money, type PaymentMethod } from "@/lib/pdv";
import { formatMoney, formatQty } from "@/lib/units";
import { formatDateTime } from "@/lib/format";
import { PrintButton } from "@/app/(app)/orcamentos/print-button";
import { CancelForm } from "../cancel-form";

export const metadata: Metadata = { title: "Venda" };

export default async function VendaPage({ params }: PageProps<"/vendas/[id]">) {
  const { id } = await params;
  const ctx = await getContext();
  const supabase = await createClient();
  const [{ data: s }, { data: items }, { data: pays }, names] = await Promise.all([
    supabase.from("sales").select("*, customers(name, document), stores(name, address, phone, cnpj), quotes(number), cash_sessions(number)").eq("id", id).eq("tenant_id", ctx.tenantId).maybeSingle(),
    supabase.from("sale_items").select("id, description, qty, unit_code, unit_price, discount_pct, total").eq("sale_id", id).order("position"),
    supabase.from("sale_payments").select("id, method, amount, received, installments").eq("sale_id", id),
    memberNames(ctx.tenantId),
  ]);
  if (!s) notFound();
  const store = s.stores as { name: string; address: string | null; phone: string | null; cnpj: string | null };
  const customer = s.customers as { name: string; document: string | null } | null;
  const quote = s.quotes as { number: number } | null;
  const cancelled = s.status === "cancelada";
  const change = money((pays ?? []).reduce((a, p) => a + (p.received === null ? 0 : Number(p.received) - Number(p.amount)), 0));
  const cash = (pays ?? []).filter((p) => p.method === "dinheiro").reduce((a, p) => a + Number(p.amount), 0);

  return (
    <div className="mx-auto max-w-md space-y-4 print:max-w-none">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link href="/vendas" className="text-sm text-stone-600 hover:underline">← Vendas</Link>
        <div className="flex gap-2"><PrintButton /><Link href="/pdv" className="btn-primary">Nova venda</Link></div>
      </div>

      <section className="receipt card text-sm print:rounded-none print:border-0 print:p-0 print:text-xs print:shadow-none">
        <div className="text-center">
          <p className="text-base font-semibold">{ctx.tenantName}</p>
          <p>{store.name}{store.cnpj ? ` · CNPJ ${store.cnpj}` : ""}</p>
          {store.address && <p>{store.address}</p>}
          {store.phone && <p>{store.phone}</p>}
        </div>
        <div className="my-3 border-y border-dashed border-stone-300 py-2">
          <p className="flex justify-between"><strong>Venda #{s.number}</strong><span>{formatDateTime(s.created_at)}</span></p>
          <p>Cliente: {customer?.name ?? s.customer_name ?? "Consumidor"}{customer?.document ? ` · ${customer.document}` : ""}</p>
          <p>Vendedor: {names.get(s.seller_id) ?? "—"}</p>
          {quote && <p>Orçamento #{quote.number}</p>}
        </div>
        {cancelled && <p className="mb-3 border border-red-700 p-2 text-center font-semibold text-red-700">CANCELADA{s.cancelled_at ? ` em ${formatDateTime(s.cancelled_at)}` : ""}<br /><span className="font-normal">{s.cancel_reason}</span></p>}
        <ul className="space-y-2">
          {(items ?? []).map((i) => (
            <li key={i.id}>
              <p>{i.description}</p>
              <p className="flex justify-between text-stone-600 print:text-black">
                <span>{formatQty(Number(i.qty))} {i.unit_code} x {formatMoney(Number(i.unit_price))}{Number(i.discount_pct) > 0 ? ` (-${formatQty(Number(i.discount_pct))}%)` : ""}</span>
                <span className="tabular-nums">{formatMoney(Number(i.total))}</span>
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-1 border-t border-dashed border-stone-300 pt-2">
          {Number(s.discount_total) > 0 && <p className="flex justify-between"><span>Desconto</span><span>- {formatMoney(Number(s.discount_total))}</span></p>}
          {Number(s.freight) > 0 && <p className="flex justify-between"><span>Frete</span><span>{formatMoney(Number(s.freight))}</span></p>}
          <p className="flex justify-between text-base font-semibold"><span>Total</span><span>{formatMoney(Number(s.total))}</span></p>
          {(pays ?? []).map((p) => (
            <p key={p.id} className="flex justify-between">
              <span>{METHOD_LABEL[p.method as PaymentMethod]}{p.installments > 1 ? ` ${p.installments}x` : ""}</span>
              <span className="tabular-nums">{formatMoney(Number(p.received ?? p.amount))}</span>
            </p>
          ))}
          {change > 0 && <p className="flex justify-between"><span>Troco</span><span>{formatMoney(change)}</span></p>}
        </div>
        <p className="mt-3 text-center text-xs text-stone-500 print:text-black">Documento sem valor fiscal</p>
      </section>

      {!cancelled && can(ctx.role, "admin") && <div className="no-print"><CancelForm saleId={s.id} cash={cash > 0 ? formatMoney(cash) : null} /></div>}
    </div>
  );
}
