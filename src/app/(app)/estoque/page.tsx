import type { Metadata } from "next";
import Link from "next/link";
import { getContext, can } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { PRODUCT_SELECT, listLocations, normalizeProduct } from "@/lib/queries";
import { describeInUnits, formatQty } from "@/lib/units";
import { formatDate } from "@/lib/format";
import { PageHeader } from "@/components/page-header";
import { MovementForm, TransferForm, type ProductOption } from "./stock-forms";

export const metadata: Metadata = { title: "Estoque" };

const KIND_LABEL: Record<string, string> = {
  entrada: "Entrada", saida: "Saída", ajuste: "Ajuste", transferencia: "Transferência", venda: "Venda", devolucao: "Devolução",
};

export default async function EstoquePage({ searchParams }: PageProps<"/estoque">) {
  const ctx = await getContext();
  const produto = (await searchParams).produto;
  const productFilter = typeof produto === "string" ? produto : undefined;
  const supabase = await createClient();

  const [{ data: pdata }, locations, { data: balances }, movementsRes] = await Promise.all([
    supabase.from("products").select(PRODUCT_SELECT).eq("tenant_id", ctx.tenantId).eq("active", true).order("name"),
    listLocations(ctx.tenantId),
    supabase.from("stock_balances").select("product_id, location_id, qty_base").eq("tenant_id", ctx.tenantId),
    (() => {
      let q = supabase.from("stock_movements")
        .select("id, created_at, kind, qty_base, note, product_id, location_id")
        .eq("tenant_id", ctx.tenantId).order("created_at", { ascending: false }).limit(30);
      if (productFilter) q = q.eq("product_id", productFilter);
      return q;
    })(),
  ]);
  const products = (pdata ?? []).map(normalizeProduct).filter((p) => p !== null);
  const byId = new Map(products.map((p) => [p.id, p]));
  const locName = new Map(locations.map((l) => [l.id, l.name]));
  const bal = new Map<string, number>();
  for (const b of balances ?? []) bal.set(`${b.product_id}:${b.location_id}`, Number(b.qty_base));

  const shown = productFilter ? products.filter((p) => p.id === productFilter) : products;
  const options: ProductOption[] = products.map((p) => ({
    id: p.id,
    label: `${p.sku} · ${p.name}`,
    units: (p.product_units ?? []).map((pu) => ({ id: pu.unit_id, code: pu.units.code })),
  }));
  const unitsOf = (id: string) => (byId.get(id)?.product_units ?? []).map((pu) => ({ unitId: pu.unit_id, code: pu.units.code, factor: pu.factor, allowFraction: pu.allow_fraction }));

  return (
    <>
      <PageHeader title="Estoque" subtitle="Saldo por local, sempre calculado pelos movimentos">
        {productFilter && <Link href="/estoque" className="btn-secondary">Ver todos</Link>}
      </PageHeader>

      {can(ctx.role, "estoque") && products.length > 0 && (
        <div className="mb-6 space-y-4">
          <MovementForm products={options} locations={locations} defaultProduct={productFilter} />
          {locations.length > 1 && <TransferForm products={options} locations={locations} defaultProduct={productFilter} />}
        </div>
      )}

      <div className="card mb-6 overflow-x-auto p-0">
        <table className="table">
          <thead>
            <tr><th>Produto</th>{locations.map((l) => <th key={l.id}>{l.name}</th>)}<th>Total</th></tr>
          </thead>
          <tbody>
            {shown.map((p) => {
              const total = locations.reduce((s, l) => s + (bal.get(`${p.id}:${l.id}`) ?? 0), 0);
              const code = p.base_unit?.code ?? "";
              return (
                <tr key={p.id}>
                  <td><Link href={`/estoque?produto=${p.id}`} className="hover:underline">{p.name}</Link></td>
                  {locations.map((l) => <td key={l.id}>{describeInUnits(bal.get(`${p.id}:${l.id}`) ?? 0, code, unitsOf(p.id))}</td>)}
                  <td className={total < p.min_stock ? "font-medium text-red-700" : "font-medium"}>{describeInUnits(total, code, unitsOf(p.id))}</td>
                </tr>
              );
            })}
            {!shown.length && <tr><td colSpan={locations.length + 2} className="py-8 text-center text-stone-500">Cadastre produtos para controlar o estoque.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 className="mb-2 font-semibold">Últimos movimentos</h2>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Data</th><th>Produto</th><th>Local</th><th>Tipo</th><th className="text-right">Quantidade</th><th>Obs.</th></tr></thead>
          <tbody>
            {(movementsRes.data ?? []).map((m) => (
              <tr key={m.id}>
                <td>{formatDate(m.created_at)}</td>
                <td>{byId.get(m.product_id)?.name ?? "—"}</td>
                <td>{locName.get(m.location_id) ?? "—"}</td>
                <td><span className="badge">{KIND_LABEL[m.kind] ?? m.kind}</span></td>
                <td className={`text-right ${Number(m.qty_base) < 0 ? "text-red-700" : "text-green-700"}`}>
                  {Number(m.qty_base) > 0 ? "+" : ""}{formatQty(Number(m.qty_base))} {byId.get(m.product_id)?.base_unit?.code}
                </td>
                <td className="text-stone-600">{m.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
