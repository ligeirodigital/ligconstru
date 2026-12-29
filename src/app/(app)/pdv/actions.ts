"use server";

import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { dbError } from "@/lib/cash";
import type { Settled } from "@/lib/pdv";

export interface SaleInput {
  key: string;
  sessionId: string;
  locationId: string;
  items: { product_id: string; unit_id: string; qty: number; discount_pct: number }[];
  payments: Settled["payments"];
  customerId: string | null;
  customerName: string | null;
  discount: number;
  quoteId: string | null;
}

export type SaleResult = { error: string } | { id: string; number: number; total: number };

/** Preço, estoque e pagamento são conferidos no banco; repetir com a mesma chave devolve a mesma venda. */
export async function finalizeSale(input: SaleInput): Promise<SaleResult> {
  await getContext();
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("finalize_sale", {
    p_session: input.sessionId,
    p_key: input.key,
    p_location: input.locationId,
    p_items: input.items,
    p_payments: input.payments,
    p_customer: input.customerId,
    p_customer_name: input.customerName,
    p_discount: input.discount,
    p_quote: input.quoteId,
  });
  if (error) return { error: dbError(error) };
  const { data: sale } = await supabase.from("sales").select("number, total").eq("id", id).single();
  revalidatePath("/vendas");
  revalidatePath("/caixa", "layout");
  revalidatePath("/estoque");
  revalidatePath("/painel");
  if (input.quoteId) revalidatePath("/orcamentos", "layout");
  return { id: id as string, number: Number(sale?.number ?? 0), total: Number(sale?.total ?? 0) };
}
