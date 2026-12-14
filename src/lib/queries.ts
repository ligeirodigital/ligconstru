import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Location, Product, Unit } from "@/lib/types";

export const PRODUCT_SELECT =
  "id, sku, ean, name, brand, ncm, cest, base_unit_id, sale_price, cost_price, loss_pct, min_stock, active, base_unit:units!products_base_unit_id_fkey(code, name, kind), product_units(id, unit_id, factor, allow_fraction, sellable, units(code, name))";

export async function listUnits(): Promise<Unit[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("units").select("id, code, name, kind").order("kind").order("code");
  if (error) throw error;
  return data as Unit[];
}

export async function listLocations(tenantId: string): Promise<Location[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("stock_locations").select("id, name, store_id")
    .eq("tenant_id", tenantId).eq("active", true).order("name");
  if (error) throw error;
  return data as Location[];
}

export async function getProduct(id: string): Promise<Product | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("products").select(PRODUCT_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return normalizeProduct(data);
}

/** O PostgREST devolve numeric como string em alguns casos; normaliza para number. */
export function normalizeProduct(p: unknown): Product | null {
  if (!p) return null;
  const x = p as Product;
  return {
    ...x,
    sale_price: Number(x.sale_price),
    cost_price: Number(x.cost_price),
    loss_pct: Number(x.loss_pct),
    min_stock: Number(x.min_stock),
    product_units: (x.product_units ?? [])
      .map((pu) => ({ ...pu, factor: Number(pu.factor) }))
      .sort((a, b) => a.factor - b.factor),
  };
}

/** Saldo por produto (todas as localizações) ou por local. */
export async function stockByProduct(tenantId: string): Promise<Map<string, number>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("stock_balances").select("product_id, qty_base").eq("tenant_id", tenantId);
  if (error) throw error;
  const m = new Map<string, number>();
  for (const r of data ?? []) m.set(r.product_id, (m.get(r.product_id) ?? 0) + Number(r.qty_base));
  return m;
}
