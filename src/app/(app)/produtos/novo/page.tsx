import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getContext, can } from "@/lib/context";
import { listUnits } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NovoProdutoPage() {
  const ctx = await getContext();
  if (!can(ctx.role, "produtos")) redirect("/produtos");
  const units = await listUnits();
  return (
    <>
      <PageHeader title="Novo produto" />
      <ProductForm units={units} canEdit />
    </>
  );
}
