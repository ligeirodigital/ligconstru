"use server";

import { revalidatePath } from "next/cache";
import { getContext, can } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { parseProductsCsv } from "@/lib/import";

export type ImportState = {
  error?: string;
  created?: number;
  updated?: number;
  skipped?: number;
  errors?: { line: number; message: string }[];
};

const MAX_ROWS = 3000;

export async function importProducts(_: ImportState, form: FormData): Promise<ImportState> {
  const ctx = await getContext();
  if (!can(ctx.role, "produtos")) return { error: "Sem permissão para cadastrar produtos." };
  const text = String(form.get("csv") ?? "");
  const updateExisting = form.get("update") === "1";
  const locationId = String(form.get("location_id") ?? "");
  if (!text.trim()) return { error: "Cole o conteúdo da planilha ou escolha um arquivo." };

  const supabase = await createClient();
  const { data: units, error: uErr } = await supabase.from("units").select("id, code");
  if (uErr) return { error: uErr.message };
  const unitId = new Map((units ?? []).map((u) => [u.code, u.id]));
  const parsed = parseProductsCsv(text, new Set(unitId.keys()));
  if (!parsed.rows.length) return { errors: parsed.errors, created: 0, updated: 0, skipped: 0 };
  if (parsed.rows.length > MAX_ROWS) return { error: `Importe no máximo ${MAX_ROWS} produtos por vez.` };

  const { data: existing } = await supabase.from("products").select("id, sku").eq("tenant_id", ctx.tenantId);
  const bySku = new Map((existing ?? []).map((p) => [p.sku.toLowerCase(), p.id]));
  const errors = [...parsed.errors];
  let created = 0, updated = 0, skipped = 0;

  const toCreate = parsed.rows.filter((r) => !bySku.has(r.sku.toLowerCase()));
  const toUpdate = parsed.rows.filter((r) => bySku.has(r.sku.toLowerCase()));

  // Novos produtos em lotes
  for (let i = 0; i < toCreate.length; i += 500) {
    const chunk = toCreate.slice(i, i + 500);
    const { data, error } = await supabase.from("products").insert(chunk.map((r) => ({
      tenant_id: ctx.tenantId, sku: r.sku, name: r.name, base_unit_id: unitId.get(r.unit),
      sale_price: r.price, cost_price: r.cost, ncm: r.ncm, ean: r.ean, brand: r.brand, loss_pct: r.lossPct,
    }))).select("id, sku");
    if (error) {
      errors.push({ line: chunk[0].line, message: `Erro ao gravar a partir desta linha: ${error.message}` });
      continue;
    }
    created += data.length;
    for (const p of data) bySku.set(p.sku.toLowerCase(), p.id);
  }

  if (updateExisting) {
    for (const r of toUpdate) {
      const { error } = await supabase.from("products").update({
        name: r.name, sale_price: r.price, cost_price: r.cost, ncm: r.ncm, ean: r.ean, brand: r.brand, loss_pct: r.lossPct,
      }).eq("id", bySku.get(r.sku.toLowerCase())!);
      if (error) errors.push({ line: r.line, message: error.message });
      else updated++;
    }
  } else skipped = toUpdate.length;

  // Embalagens (novos e, se pedido, existentes)
  const packRows = (updateExisting ? parsed.rows : toCreate)
    .filter((r) => r.packUnit && bySku.has(r.sku.toLowerCase()))
    .map((r) => ({
      tenant_id: ctx.tenantId, product_id: bySku.get(r.sku.toLowerCase())!, unit_id: unitId.get(r.packUnit!)!,
      factor: r.packFactor!, allow_fraction: false,
    }));
  for (let i = 0; i < packRows.length; i += 500) {
    const { error } = await supabase.from("product_units").upsert(packRows.slice(i, i + 500), { onConflict: "product_id,unit_id" });
    if (error) errors.push({ line: 0, message: `Embalagens: ${error.message}` });
  }

  // Estoque inicial só para produtos novos
  if (locationId) {
    const moves = toCreate.filter((r) => r.stock > 0 && bySku.has(r.sku.toLowerCase())).map((r) => ({
      tenant_id: ctx.tenantId, product_id: bySku.get(r.sku.toLowerCase())!, location_id: locationId,
      qty_base: r.stock, kind: "entrada", unit_cost: r.cost || null, note: "Estoque inicial (importação)",
    }));
    for (let i = 0; i < moves.length; i += 500) {
      const { error } = await supabase.from("stock_movements").insert(moves.slice(i, i + 500));
      if (error) errors.push({ line: 0, message: `Estoque inicial: ${error.message}` });
    }
  }

  revalidatePath("/produtos");
  revalidatePath("/estoque");
  return { created, updated, skipped, errors: errors.sort((a, b) => a.line - b.line) };
}
