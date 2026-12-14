"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { parseDecimal, str } from "@/lib/format";

export type State = { error?: string; ok?: string };

export async function saveCustomer(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  const supabase = await createClient();
  const id = str(form.get("id"));
  const fields = {
    kind: form.get("kind") === "PJ" ? "PJ" : "PF",
    name: str(form.get("name")),
    document: str(form.get("document"))?.replace(/\D/g, "") || null,
    phone: str(form.get("phone")),
    email: str(form.get("email")),
    address: str(form.get("address")),
    credit_limit: parseDecimal(form.get("credit_limit")) || 0,
    notes: str(form.get("notes")),
  };
  if (!fields.name) return { error: "Informe o nome." };
  const doc = fields.document;
  if (doc && !((fields.kind === "PF" && doc.length === 11) || (fields.kind === "PJ" && doc.length === 14)))
    return { error: fields.kind === "PF" ? "CPF deve ter 11 dígitos." : "CNPJ deve ter 14 dígitos." };

  if (id) {
    const { error } = await supabase.from("customers").update(fields).eq("id", id);
    if (error) return { error: friendly(error.message) };
    revalidatePath(`/clientes/${id}`);
    return { ok: "Cliente salvo." };
  }
  const { data, error } = await supabase.from("customers").insert({ ...fields, tenant_id: ctx.tenantId }).select("id").single();
  if (error) return { error: friendly(error.message) };
  revalidatePath("/clientes");
  redirect(`/clientes/${data.id}`);
}

export async function addJobSite(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  const supabase = await createClient();
  const customerId = str(form.get("customer_id"));
  const name = str(form.get("name"));
  const address = str(form.get("address"));
  if (!customerId || !name || !address) return { error: "Informe nome e endereço da obra." };
  const { error } = await supabase.from("job_sites").insert({
    tenant_id: ctx.tenantId, customer_id: customerId, name, address,
    contact_name: str(form.get("contact_name")), contact_phone: str(form.get("contact_phone")),
  });
  if (error) return { error: error.message };
  revalidatePath(`/clientes/${customerId}`);
  return { ok: "Obra adicionada." };
}

function friendly(msg: string) {
  if (msg.includes("customers_document_uniq")) return "Já existe um cliente com esse documento.";
  return msg;
}
