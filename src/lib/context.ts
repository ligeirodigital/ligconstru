import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "dono" | "gerente" | "vendedor" | "caixa" | "estoquista";

export interface AppContext {
  userId: string;
  email: string | null;
  tenantId: string;
  tenantName: string;
  role: Role;
}

/** Usuário logado + empresa ativa. Redireciona para login ou cadastro da empresa. */
export const getContext = cache(async (): Promise<AppContext> => {
  const supabase = await createClient();
  // getClaims valida a assinatura do token aqui mesmo; getUser faria uma ida extra ao Supabase em toda tela.
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/login");
  const { sub: userId, email } = auth.claims;

  const { data: memberships, error } = await supabase
    .from("memberships")
    .select("tenant_id, role, tenants(name)")
    .eq("user_id", userId)
    .order("created_at");
  if (error) throw error;
  const m = memberships?.[0] as unknown as { tenant_id: string; role: Role; tenants: { name: string } } | undefined;
  if (!m) redirect("/onboarding");

  return {
    userId,
    email: email ?? null,
    tenantId: m.tenant_id,
    tenantName: m.tenants.name,
    role: m.role,
  };
});

export function can(role: Role, action: "produtos" | "estoque" | "vendas" | "admin"): boolean {
  switch (action) {
    case "admin":
      return role === "dono" || role === "gerente";
    case "produtos":
    case "estoque":
      return role === "dono" || role === "gerente" || role === "estoquista";
    case "vendas":
      return role !== "estoquista";
  }
}
