import type { Metadata } from "next";
import Link from "next/link";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { CustomerForm } from "./forms";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientesPage({ searchParams }: PageProps<"/clientes">) {
  const ctx = await getContext();
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().replace(/[%,()]/g, " ");
  const novo = sp.novo === "1";
  const supabase = await createClient();
  let query = supabase.from("customers").select("id, name, kind, document, phone, job_sites(count)")
    .eq("tenant_id", ctx.tenantId).order("name").limit(200);
  if (q) query = query.or(`name.ilike.%${q}%,document.ilike.%${q.replace(/\D/g, "") || q}%,phone.ilike.%${q}%`);
  const { data, error } = await query;
  if (error) throw error;
  return (
    <>
      <PageHeader title="Clientes e obras">
        <Link href="/clientes?novo=1" className="btn-primary">Novo cliente</Link>
      </PageHeader>
      {novo && <div className="mb-6"><CustomerForm /></div>}
      <form className="mb-4 flex max-w-md gap-2">
        <input className="input" name="q" defaultValue={q} placeholder="Nome, CPF/CNPJ ou telefone" />
        <button className="btn-secondary">Buscar</button>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="table">
          <thead><tr><th>Nome</th><th>Documento</th><th>Telefone</th><th>Obras</th></tr></thead>
          <tbody>
            {(data ?? []).map((c) => (
              <tr key={c.id}>
                <td><Link href={`/clientes/${c.id}`} className="font-medium hover:underline">{c.name}</Link> <span className="badge">{c.kind}</span></td>
                <td>{c.document}</td>
                <td>{c.phone}</td>
                <td>{(c.job_sites as unknown as { count: number }[])[0]?.count ?? 0}</td>
              </tr>
            ))}
            {!data?.length && <tr><td colSpan={4} className="py-8 text-center text-stone-500">Nenhum cliente.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
