"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { parseDecimal, str } from "@/lib/format";

export type FormState = { error?: string };

interface UnitInput {
  unit_id: string;
  factor: number;
  allow_fraction: boolean;
}

function readUnits(form: FormData): UnitInput[] | string {
  const ids = form.getAll("pu_unit").map(String);
  const factors = form.getAll("pu_factor");
  const fractions = form.getAll("pu_fraction").map(String);
  const out: UnitInput[] = [];
  for (let i = 0; i < ids.length; i++) {
    if (!ids[i]) continue;
    const factor = parseDecimal(factors[i]);
    if (!(factor > 0)) return "Informe um fator maior que zero para cada unidade.";
    out.push({ unit_id: ids[i], factor, allow_fraction: fractions[i] === "1" });
  }
  if (new Set(out.map((u) => u.unit_id)).size !== out.length) return "A mesma unidade aparece duas vezes.";
  return out;
}

export async function saveProduct(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await getContext();
  const supabase = await createClient();
  const id = str(form.get("id"));
  const baseUnit = str(form.get("base_unit_id"));
  const ncm = str(form.get("ncm"))?.replace(/\D/g, "") || null;
  const cest = str(form.get("cest"))?.replace(/\D/g, "") || null;

  const fields = {
    sku: str(form.get("sku")),
    ean: str(form.get("ean")),
    name: str(form.get("name")),
    brand: str(form.get("brand")),
    ncm,
    cest,
    sale_price: parseDecimal(form.get("sale_price")) || 0,
    cost_price: parseDecimal(form.get("cost_price")) || 0,
    loss_pct: parseDecimal(form.get("loss_pct")) || 0,
    min_stock: parseDecimal(form.get("min_stock")) || 0,
    active: form.get("active") !== "0",
  };
  if (!fields.sku || !fields.name) return { error: "Código e descrição são obrigatórios." };
  if (ncm && ncm.length !== 8) return { error: "NCM deve ter 8 dígitos." };
  if (cest && cest.length !== 7) return { error: "CEST deve ter 7 dígitos." };
  const units = readUnits(form);
  if (typeof units === "string") return { error: units };

  let productId = id;
  if (id) {
    const { error } = await supabase.from("products").update(fields).eq("id", id).eq("tenant_id", ctx.tenantId);
    if (error) return { error: friendly(error.message) };
  } else {
    if (!baseUnit) return { error: "Escolha a unidade base." };
    const { data, error } = await supabase
      .from("products")
      .insert({ ...fields, tenant_id: ctx.tenantId, base_unit_id: baseUnit })
      .select("id, base_unit_id")
      .single();
    if (error) return { error: friendly(error.message) };
    productId = data.id;
  }

  // Sincroniza unidades extras (a base fica sempre com fator 1, mantida pelo banco).
  const { data: product } = await supabase.from("products").select("base_unit_id").eq("id", productId!).single();
  const extras = units.filter((u) => u.unit_id !== product?.base_unit_id);
  const baseFraction = units.find((u) => u.unit_id === product?.base_unit_id)?.allow_fraction;

  const { data: existing } = await supabase.from("product_units").select("unit_id").eq("product_id", productId!);
  const keep = new Set([product?.base_unit_id, ...extras.map((u) => u.unit_id)]);
  const toDelete = (existing ?? []).map((e) => e.unit_id).filter((u) => !keep.has(u));
  if (toDelete.length) {
    const { error } = await supabase.from("product_units").delete().eq("product_id", productId!).in("unit_id", toDelete);
    if (error) return { error: friendly(error.message) };
  }
  if (extras.length) {
    const { error } = await supabase.from("product_units").upsert(
      extras.map((u) => ({ ...u, tenant_id: ctx.tenantId, product_id: productId })),
      { onConflict: "product_id,unit_id" },
    );
    if (error) return { error: friendly(error.message) };
  }
  if (baseFraction !== undefined) {
    await supabase.from("product_units").update({ allow_fraction: baseFraction })
      .eq("product_id", productId!).eq("unit_id", product!.base_unit_id);
  }

  revalidatePath("/produtos");
  redirect(`/produtos/${productId}?salvo=1`);
}

function friendly(msg: string) {
  if (msg.includes("products_tenant_id_sku_key")) return "Já existe um produto com esse código.";
  if (msg.includes("products_ean_uniq")) return "Já existe um produto com esse código de barras.";
  if (msg.includes("row-level security")) return "Seu usuário não tem permissão para alterar produtos.";
  return msg;
}
