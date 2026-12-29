"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { dbError } from "@/lib/cash";
import { parseDecimal, str } from "@/lib/format";

export type CashState = { error?: string; ok?: string };

export async function openCash(_: CashState, form: FormData): Promise<CashState> {
  await getContext();
  const store = str(form.get("store_id"));
  const raw = str(form.get("amount"));
  const amount = raw ? parseDecimal(raw) : 0;
  if (!store) return { error: "Escolha a loja." };
  if (!(amount >= 0)) return { error: "Fundo de troco inválido." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("open_cash", { p_store: store, p_amount: amount });
  if (error) return { error: dbError(error) };
  revalidatePath("/caixa");
  revalidatePath("/pdv");
  redirect("/pdv");
}

export async function addCashMovement(_: CashState, form: FormData): Promise<CashState> {
  await getContext();
  const kind = str(form.get("kind"));
  const amount = parseDecimal(form.get("amount"));
  if (!(amount > 0)) return { error: "Informe um valor maior que zero." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_cash_movement", {
    p_session: str(form.get("session_id")), p_kind: kind, p_amount: amount, p_reason: str(form.get("reason")), p_key: str(form.get("key")),
  });
  if (error) return { error: dbError(error) };
  revalidatePath("/caixa", "layout");
  return { ok: kind === "sangria" ? "Sangria registrada." : "Suprimento registrado." };
}

export async function closeCash(_: CashState, form: FormData): Promise<CashState> {
  await getContext();
  const id = str(form.get("session_id"));
  const counted = parseDecimal(form.get("counted"));
  if (!id || !(counted >= 0)) return { error: "Informe quanto dinheiro foi contado na gaveta." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_cash", { p_session: id, p_counted: counted, p_notes: str(form.get("notes")) });
  if (error) return { error: dbError(error) };
  revalidatePath("/caixa", "layout");
  revalidatePath("/pdv");
  redirect(`/caixa/${id}`);
}
