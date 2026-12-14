"use server";

import { revalidatePath } from "next/cache";
import { getContext, can } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { parseDecimal, str } from "@/lib/format";
import { isValidQty, toBase } from "@/lib/units";

export type StockState = { error?: string; ok?: string };

async function loadUnit(productId: string, unitId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("product_units").select("factor, allow_fraction, units(code)")
    .eq("product_id", productId).eq("unit_id", unitId).maybeSingle();
  return data as unknown as { factor: number; allow_fraction: boolean; units: { code: string } } | null;
}

export async function addMovement(_: StockState, form: FormData): Promise<StockState> {
  const ctx = await getContext();
  if (!can(ctx.role, "estoque")) return { error: "Sem permissão para movimentar estoque." };
  const productId = str(form.get("product_id"));
  const unitId = str(form.get("unit_id"));
  const locationId = str(form.get("location_id"));
  const kind = str(form.get("kind"));
  const qty = parseDecimal(form.get("qty"));
  if (!productId || !unitId || !locationId) return { error: "Escolha produto, unidade e local." };
  if (!["entrada", "saida", "ajuste"].includes(kind ?? "")) return { error: "Tipo inválido." };
  if (!(qty > 0) && kind !== "ajuste") return { error: "Quantidade deve ser maior que zero." };
  if (!qty) return { error: "Informe a quantidade." };
  const unit = await loadUnit(productId, unitId);
  if (!unit) return { error: "Unidade não cadastrada para este produto." };
  if (!isValidQty(Math.abs(qty), unit.allow_fraction)) return { error: `${unit.units.code} não aceita quantidade fracionada.` };

  const signed = kind === "saida" ? -toBase(qty, Number(unit.factor)) : toBase(qty, Number(unit.factor));
  const supabase = await createClient();
  const { error } = await supabase.from("stock_movements").insert({
    tenant_id: ctx.tenantId,
    product_id: productId,
    location_id: locationId,
    qty_base: signed,
    kind,
    unit_cost: parseDecimal(form.get("unit_cost")) || null,
    note: str(form.get("note")),
  });
  if (error) return { error: error.message };
  revalidatePath("/estoque");
  revalidatePath("/produtos");
  return { ok: `Movimento registrado: ${qty.toLocaleString("pt-BR")} ${unit.units.code}.` };
}

export async function transfer(_: StockState, form: FormData): Promise<StockState> {
  const ctx = await getContext();
  if (!can(ctx.role, "estoque")) return { error: "Sem permissão para movimentar estoque." };
  const productId = str(form.get("product_id"));
  const unitId = str(form.get("unit_id"));
  const from = str(form.get("from"));
  const to = str(form.get("to"));
  const qty = parseDecimal(form.get("qty"));
  if (!productId || !unitId || !from || !to) return { error: "Preencha todos os campos." };
  if (from === to) return { error: "Origem e destino precisam ser diferentes." };
  if (!(qty > 0)) return { error: "Quantidade deve ser maior que zero." };
  const unit = await loadUnit(productId, unitId);
  if (!unit) return { error: "Unidade não cadastrada para este produto." };
  if (!isValidQty(qty, unit.allow_fraction)) return { error: `${unit.units.code} não aceita quantidade fracionada.` };
  const supabase = await createClient();
  const { error } = await supabase.rpc("transfer_stock", {
    p_product: productId, p_from: from, p_to: to, p_qty_base: toBase(qty, Number(unit.factor)), p_note: str(form.get("note")),
  });
  if (error) return { error: error.message };
  revalidatePath("/estoque");
  return { ok: "Transferência registrada." };
}
