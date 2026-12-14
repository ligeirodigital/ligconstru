"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createCompany(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Informe o nome da loja." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_tenant", {
    p_name: name,
    p_cnpj: String(form.get("cnpj") ?? "").replace(/\D/g, "") || null,
    p_store_name: String(form.get("store") ?? "").trim() || "Loja principal",
  });
  if (error) return { error: error.message };
  redirect("/painel");
}
