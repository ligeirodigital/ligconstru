"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getContext, can } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { parseDecimal, str } from "@/lib/format";
import { isValidQty, priceFor } from "@/lib/units";

export type State = { error?: string; ok?: string };

export async function createQuote(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  if (!can(ctx.role, "vendas")) return { error: "Sem permissão para vender." };
  const supabase = await createClient();
  const customerId = str(form.get("customer_id"));
  const customerName = str(form.get("customer_name"));
  if (!customerId && !customerName) return { error: "Escolha um cliente ou digite o nome do cliente de balcão." };
  const { data: store } = await supabase.from("stores").select("id").eq("tenant_id", ctx.tenantId).order("created_at").limit(1).single();
  if (!store) return { error: "Nenhuma loja cadastrada." };
  const days = Math.max(1, Math.min(90, Number(form.get("valid_days")) || 7));
  const validUntil = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  const { data, error } = await supabase.from("quotes").insert({
    tenant_id: ctx.tenantId,
    store_id: store.id,
    customer_id: customerId,
    job_site_id: str(form.get("job_site_id")),
    customer_name: customerId ? null : customerName,
    customer_phone: str(form.get("customer_phone")),
    valid_until: validUntil,
  }).select("id").single();
  if (error) return { error: error.message };
  revalidatePath("/orcamentos");
  redirect(`/orcamentos/${data.id}`);
}

export async function addItem(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  const supabase = await createClient();
  const quoteId = str(form.get("quote_id"));
  const productId = str(form.get("product_id"));
  const unitId = str(form.get("unit_id"));
  const qty = parseDecimal(form.get("qty"));
  const discount = parseDecimal(form.get("discount_pct")) || 0;
  if (!quoteId || !productId || !unitId) return { error: "Escolha o produto e a unidade." };
  if (discount < 0 || discount > 100) return { error: "Desconto entre 0 e 100%." };

  const [{ data: quote }, { data: product }, { data: pu }] = await Promise.all([
    supabase.from("quotes").select("status").eq("id", quoteId).single(),
    supabase.from("products").select("name, sale_price").eq("id", productId).single(),
    supabase.from("product_units").select("factor, allow_fraction, units(code)").eq("product_id", productId).eq("unit_id", unitId).maybeSingle(),
  ]);
  if (!quote || !["rascunho", "enviado"].includes(quote.status)) return { error: "Este orçamento não pode mais ser alterado." };
  if (!product || !pu) return { error: "Produto ou unidade não encontrado." };
  const unit = pu as unknown as { factor: number; allow_fraction: boolean; units: { code: string } };
  if (!isValidQty(qty, unit.allow_fraction)) return { error: `Quantidade inválida: ${unit.units.code} não aceita fração.` };

  const priceInput = parseDecimal(form.get("unit_price"));
  const unitPrice = priceInput >= 0 ? priceInput : priceFor(Number(product.sale_price), Number(unit.factor));
  const { count } = await supabase.from("quote_items").select("id", { count: "exact", head: true }).eq("quote_id", quoteId);

  const { error } = await supabase.from("quote_items").insert({
    tenant_id: ctx.tenantId,
    quote_id: quoteId,
    position: (count ?? 0) + 1,
    product_id: productId,
    description: product.name,
    unit_id: unitId,
    unit_code: unit.units.code,
    factor: unit.factor,
    qty,
    measure_note: str(form.get("measure_note")),
    unit_price: unitPrice,
    discount_pct: discount,
  });
  if (error) return { error: error.message };
  revalidatePath(`/orcamentos/${quoteId}`);
  return { ok: "Item adicionado." };
}

export async function removeItem(form: FormData) {
  await getContext();
  const supabase = await createClient();
  const id = str(form.get("item_id"));
  const quoteId = str(form.get("quote_id"));
  if (!id || !quoteId) return;
  await supabase.from("quote_items").delete().eq("id", id).eq("quote_id", quoteId);
  revalidatePath(`/orcamentos/${quoteId}`);
}

const ALLOWED: Record<string, string[]> = {
  rascunho: ["enviado", "aprovado", "recusado"],
  enviado: ["aprovado", "recusado", "rascunho"],
  aprovado: ["enviado"],
  recusado: ["rascunho"],
  expirado: ["rascunho"],
};

export async function setStatus(form: FormData) {
  await getContext();
  const supabase = await createClient();
  const id = str(form.get("quote_id"));
  const to = str(form.get("status"));
  if (!id || !to) return;
  const { data: q } = await supabase.from("quotes").select("status").eq("id", id).single();
  if (!q || !ALLOWED[q.status]?.includes(to)) return;
  const patch: Record<string, unknown> = { status: to };
  if (to === "rascunho") patch.valid_until = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  await supabase.from("quotes").update(patch).eq("id", id);
  revalidatePath(`/orcamentos/${id}`);
  revalidatePath("/orcamentos");
}

export async function updateTotals(_: State, form: FormData): Promise<State> {
  await getContext();
  const supabase = await createClient();
  const id = str(form.get("quote_id"));
  if (!id) return { error: "Orçamento inválido." };
  const discount = parseDecimal(form.get("discount_total")) || 0;
  const freight = parseDecimal(form.get("freight")) || 0;
  if (discount < 0 || freight < 0) return { error: "Valores não podem ser negativos." };
  const { error } = await supabase.from("quotes").update({ discount_total: discount, freight, notes: str(form.get("notes")) }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath(`/orcamentos/${id}`);
  return { ok: "Salvo." };
}
