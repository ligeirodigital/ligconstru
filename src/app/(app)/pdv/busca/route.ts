import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Busca de produtos do PDV. O acesso à empresa é conferido por RLS dentro da função. */
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_products", {
    p_tenant: p.get("empresa"), p_term: p.get("q") ?? "", p_location: p.get("local") || null,
  });
  if (error) return Response.json({ error: "Falha na busca." }, { status: 400 });
  return Response.json(data);
}
