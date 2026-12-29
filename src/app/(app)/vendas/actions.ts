"use server";

import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { dbError } from "@/lib/cash";
import { str } from "@/lib/format";

export type CancelState = { error?: string };

export async function cancelSale(_: CancelState, form: FormData): Promise<CancelState> {
  await getContext();
  const id = str(form.get("sale_id"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_sale", { p_sale: id, p_reason: str(form.get("reason")) });
  if (error) return { error: dbError(error) };
  revalidatePath("/vendas", "layout");
  revalidatePath("/caixa", "layout");
  revalidatePath("/orcamentos", "layout");
  revalidatePath("/estoque");
  return {};
}
