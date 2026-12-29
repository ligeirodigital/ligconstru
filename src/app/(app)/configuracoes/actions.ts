"use server";

import { revalidatePath } from "next/cache";
import { getContext, can } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { str } from "@/lib/format";
import { normalizePixKey } from "@/lib/pix";

export type State = { error?: string; ok?: string };

const ROLES = ["dono", "gerente", "vendedor", "caixa", "estoquista"] as const;

export async function saveCompany(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  if (ctx.role !== "dono") return { error: "Só o dono altera os dados da empresa." };
  const name = str(form.get("name"));
  const cnpj = str(form.get("cnpj"))?.replace(/\D/g, "") || null;
  if (!name) return { error: "Informe o nome da empresa." };
  if (cnpj && cnpj.length !== 14) return { error: "CNPJ deve ter 14 dígitos." };
  const supabase = await createClient();
  const { error } = await supabase.from("tenants").update({ name, cnpj }).eq("id", ctx.tenantId);
  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: "Empresa salva." };
}

export async function saveStore(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  if (!can(ctx.role, "admin")) return { error: "Sem permissão." };
  const id = str(form.get("id"));
  const name = str(form.get("name"));
  if (!id || !name) return { error: "Informe o nome da loja." };
  const supabase = await createClient();
  const { error } = await supabase.from("stores").update({
    name, address: str(form.get("address")), phone: str(form.get("phone")),
    cnpj: str(form.get("cnpj"))?.replace(/\D/g, "") || null,
  }).eq("id", id).eq("tenant_id", ctx.tenantId);
  if (error) return { error: error.message };
  revalidatePath("/configuracoes");
  return { ok: "Loja salva." };
}

export async function savePix(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  if (!can(ctx.role, "admin")) return { error: "Sem permissão." };
  const id = str(form.get("id"));
  const raw = str(form.get("pix_key"));
  const key = raw ? normalizePixKey(raw) : null;
  const city = str(form.get("pix_city"));
  if (raw && !key) return { error: "Chave inválida. Use CPF, CNPJ, e-mail, celular com DDD ou chave aleatória." };
  if (key && !city) return { error: "Informe a cidade, ela faz parte do código Pix." };
  if (!id) return { error: "Loja inválida." };
  const supabase = await createClient();
  const { error } = await supabase.from("stores").update({ pix_key: key, pix_name: str(form.get("pix_name")), pix_city: city })
    .eq("id", id).eq("tenant_id", ctx.tenantId);
  if (error) return { error: error.message };
  revalidatePath("/configuracoes");
  revalidatePath("/pdv");
  return { ok: key ? `Pix salvo com a chave ${key}.` : "Pix removido." };
}

export async function addLocation(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  if (!can(ctx.role, "admin")) return { error: "Sem permissão." };
  const name = str(form.get("name"));
  const storeId = str(form.get("store_id"));
  if (!name || !storeId) return { error: "Informe o nome do local." };
  const supabase = await createClient();
  const { error } = await supabase.from("stock_locations").insert({ tenant_id: ctx.tenantId, store_id: storeId, name });
  if (error) return { error: error.message.includes("duplicate") ? "Já existe um local com esse nome." : error.message };
  revalidatePath("/configuracoes");
  revalidatePath("/estoque");
  return { ok: "Local criado." };
}

export async function toggleLocation(form: FormData) {
  const ctx = await getContext();
  if (!can(ctx.role, "admin")) return;
  const id = str(form.get("id"));
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("stock_locations").update({ active: form.get("active") === "1" }).eq("id", id).eq("tenant_id", ctx.tenantId);
  revalidatePath("/configuracoes");
  revalidatePath("/estoque");
}

export async function addMember(_: State, form: FormData): Promise<State> {
  const ctx = await getContext();
  if (ctx.role !== "dono") return { error: "Só o dono adiciona usuários." };
  const email = str(form.get("email"));
  const role = String(form.get("role"));
  if (!email) return { error: "Informe o e-mail." };
  if (!ROLES.includes(role as (typeof ROLES)[number])) return { error: "Papel inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_member", { p_tenant: ctx.tenantId, p_email: email, p_role: role });
  if (error) return { error: error.message };
  if (data === "nao_encontrado") return { error: "Essa pessoa ainda não tem conta. Peça para ela se cadastrar no LigConstru e tente de novo." };
  revalidatePath("/configuracoes");
  return { ok: "Usuário adicionado." };
}

export async function updateMember(form: FormData) {
  const ctx = await getContext();
  if (ctx.role !== "dono") return;
  const userId = str(form.get("user_id"));
  const role = String(form.get("role"));
  if (!userId) return;
  const supabase = await createClient();
  if (role === "remover") {
    await supabase.from("memberships").delete().eq("tenant_id", ctx.tenantId).eq("user_id", userId);
  } else if (ROLES.includes(role as (typeof ROLES)[number])) {
    await supabase.from("memberships").update({ role }).eq("tenant_id", ctx.tenantId).eq("user_id", userId);
  }
  revalidatePath("/configuracoes");
}
