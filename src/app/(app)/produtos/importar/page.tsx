import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getContext, can } from "@/lib/context";
import { listLocations } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Importar produtos" };

export default async function ImportarPage() {
  const ctx = await getContext();
  if (!can(ctx.role, "produtos")) redirect("/produtos");
  const locations = await listLocations(ctx.tenantId);
  return (
    <>
      <PageHeader title="Importar produtos" subtitle="Traga o cadastro da sua planilha ou do sistema antigo" />
      <ImportForm locations={locations} />
    </>
  );
}
