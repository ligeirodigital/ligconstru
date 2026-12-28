import Link from "next/link";
import type { Metadata } from "next";
import { getContext, can } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_SELECT, normalizeProduct, stockByProduct } from "@/lib/queries";
import { describeInUnits, formatMoney } from "@/lib/units";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Produtos" };

export default async function ProdutosPage({ searchParams }: PageProps<"/produtos">) {
  const ctx = await getContext();
  const q = String((await searchParams).q ?? "").trim();
  const supabase = await createClient();
  let query = supabase.from("products").select(PRODUCT_SELECT).eq("tenant_id", ctx.tenantId).order("name").limit(200);
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, " ")}%,sku.ilike.%${q.replace(/[%,()]/g, " ")}%,ean.eq.${q.replace(/\D/g, "") || "0"}`);
  const [{ data, error }, stock] = await Promise.all([query, stockByProduct(ctx.tenantId)]);
  if (error) throw error;
  const products = (data ?? []).map(normalizeProduct).filter((p) => p !== null);

  return (
    <>
      <PageHeader title="Produtos" subtitle={`${products.length} produto(s)`}>
        {can(ctx.role, "produtos") && (
          <>
            <Link href="/produtos/importar" className="btn-secondary">Importar planilha</Link>
            <Link href="/produtos/novo" className="btn-primary">Novo produto</Link>
          </>
        )}
      </PageHeader>
      <form className="mb-4 flex max-w-md gap-2">
        <input className="input" name="q" defaultValue={q} placeholder="Buscar por nome, código ou EAN" />
        <button className="btn-secondary">Buscar</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr><th>Código</th><th>Descrição</th><th>Unidades</th><th className="text-right">Preço</th><th>Estoque</th></tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const qty = stock.get(p.id) ?? 0;
              const units = (p.product_units ?? []).map((pu) => ({ unitId: pu.unit_id, code: pu.units.code, factor: pu.factor, allowFraction: pu.allow_fraction }));
              return (
                <tr key={p.id} className={p.active ? "" : "opacity-50"}>
                  <td className="font-mono text-xs">{p.sku}</td>
                  <td><Link className="font-medium hover:underline" href={`/produtos/${p.id}`}>{p.name}</Link></td>
                  <td className="text-stone-600">{units.map((u) => u.code).join(", ")}</td>
                  <td className="text-right">{formatMoney(p.sale_price)}/{p.base_unit?.code}</td>
                  <td className={qty < p.min_stock ? "text-red-700" : ""}>{describeInUnits(qty, p.base_unit?.code ?? "", units)}</td>
                </tr>
              );
            })}
            {!products.length && (
              <tr><td colSpan={5} className="py-10 text-center text-stone-500">Nenhum produto ainda. Cadastre o primeiro ou <Link href="/produtos/importar" className="text-brand-700 underline">importe uma planilha</Link>.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
