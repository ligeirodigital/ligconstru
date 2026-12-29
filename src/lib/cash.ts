import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { PaymentMethod } from "@/lib/pdv";

export interface CashSession {
  id: string;
  store_id: string;
  number: number;
  opened_by: string;
  opened_at: string;
  opening_amount: number;
  closed_at: string | null;
  expected_cash: number | null;
  counted_cash: number | null;
  difference: number | null;
  notes: string | null;
}

export interface CashSummary {
  expected: number;
  cash_sales: number;
  movements: Partial<Record<"sangria" | "suprimento" | "estorno", number>>;
  by_method: Partial<Record<PaymentMethod, number>>;
  sales_count: number;
  sales_total: number;
  cancelled_count: number;
}

export const SESSION_SELECT = "id, store_id, number, opened_by, opened_at, opening_amount, closed_at, expected_cash, counted_cash, difference, notes";

/** Caixa aberto do usuário nesta empresa, se houver. */
export async function openSession(tenantId: string, userId: string): Promise<CashSession | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("cash_sessions").select(SESSION_SELECT)
    .eq("tenant_id", tenantId).eq("opened_by", userId).is("closed_at", null).maybeSingle();
  if (error) throw error;
  return data as CashSession | null;
}

/** E-mail de cada membro, para mostrar quem abriu o caixa ou vendeu. */
export async function memberNames(tenantId: string): Promise<Map<string, string>> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("list_members", { p_tenant: tenantId });
  return new Map(((data ?? []) as { user_id: string; email: string }[]).map((m) => [m.user_id, m.email]));
}

/** Mensagens das funções do banco já vêm em português; o resto vira um texto genérico. */
export function dbError(e: { code?: string; message: string }): string {
  return e.code === "P0001" ? e.message : "Não foi possível concluir. Confira os dados e tente de novo.";
}
