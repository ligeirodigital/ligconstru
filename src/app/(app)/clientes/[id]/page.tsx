import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { CustomerForm, JobSiteForm } from "../forms";

export const metadata: Metadata = { title: "Cliente" };

export default async function ClientePage({ params }: PageProps<"/clientes/[id]">) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from("customers")
    .select("id, kind, name, document, phone, email, address, credit_limit, notes, job_sites(id, name, address, contact_name, contact_phone, active)")
    .eq("id", id).maybeSingle();
  if (!c) notFound();
  return (
    <>
      <PageHeader title={c.name}>
        <Link href={`/orcamentos/novo?cliente=${c.id}`} className="btn-primary">Novo orçamento</Link>
      </PageHeader>
      <div className="space-y-6">
        <CustomerForm c={{ ...c, credit_limit: Number(c.credit_limit) }} />
        <section className="space-y-3">
          <h2 className="font-semibold">Obras</h2>
          <div className="card overflow-x-auto p-0">
            <table className="table">
              <thead><tr><th>Obra</th><th>Endereço</th><th>Contato</th></tr></thead>
              <tbody>
                {c.job_sites.map((j) => (
                  <tr key={j.id}><td className="font-medium">{j.name}</td><td>{j.address}</td><td>{[j.contact_name, j.contact_phone].filter(Boolean).join(" · ")}</td></tr>
                ))}
                {!c.job_sites.length && <tr><td colSpan={3} className="py-6 text-center text-stone-500">Nenhuma obra cadastrada.</td></tr>}
              </tbody>
            </table>
          </div>
          <JobSiteForm customerId={c.id} />
        </section>
      </div>
    </>
  );
}
