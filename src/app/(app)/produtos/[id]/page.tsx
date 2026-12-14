import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getContext, can } from "@/lib/context";
import { getProduct, listUnits } from "@/lib/queries";
import { PageHeader } from "@/components/page-header";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Produto" };

export default async function ProdutoPage({ params, searchParams }: PageProps<"/produtos/[id]">) {
  const { id } = await params;
  const saved = (await searchParams).salvo === "1";
  const ctx = await getContext();
  const [product, units] = await Promise.all([getProduct(id), listUnits()]);
  if (!product) notFound();
  return (
    <>
      <PageHeader title={product.name} subtitle={`Código ${product.sku}`}>
        <Link href={`/estoque?produto=${product.id}`} className="btn-secondary">Ver estoque</Link>
      </PageHeader>
      {saved && <p className="mb-4 rounded-md bg-green-50 p-3 text-sm text-green-800">Produto salvo.</p>}
      <ProductForm product={product} units={units} canEdit={can(ctx.role, "produtos")} />
    </>
  );
}
