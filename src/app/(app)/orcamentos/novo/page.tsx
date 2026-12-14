import type { Metadata } from "next";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/page-header";
import { NewQuoteForm } from "./new-quote-form";

export const metadata: Metadata = { title: "Novo orçamento" };

export default async function NovoOrcamentoPage({ searchParams }: PageProps<"/orcamentos/novo">) {
  const ctx = await getContext();
  const cliente = (await searchParams).cliente;
  const supabase = await createClient();
  const { data } = await supabase.from("customers").select("id, name, phone, job_sites(id, name)")
    .eq("tenant_id", ctx.tenantId).eq("active", true).order("name").limit(500);
  return (
    <>
      <PageHeader title="Novo orçamento" />
      <NewQuoteForm customers={data ?? []} defaultCustomer={typeof cliente === "string" ? cliente : undefined} />
    </>
  );
}
