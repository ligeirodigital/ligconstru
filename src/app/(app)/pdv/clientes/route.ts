import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Busca de clientes do PDV por nome (o acesso à empresa é conferido por RLS). */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const q = (p.get("q") ?? "").trim().replace(/[\\%_]/g, "\\$&");
  const supabase = await createClient();
  const { data, error } = await supabase.from("customers").select("id, name, document, phone")
    .eq("tenant_id", p.get("empresa") ?? "").eq("active", true).ilike("name", `%${q}%`).order("name").limit(10);
  if (error) return Response.json({ error: "Falha na busca." }, { status: 400 });
  return Response.json(data);
}
