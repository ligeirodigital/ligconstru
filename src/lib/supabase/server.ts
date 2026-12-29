import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

/** Cliente por requisição para Server Components, Server Actions e Route Handlers. */
export async function createClient() {
  // O cliente de auth lê Date.now(); com cacheComponents isso só pode rodar na requisição.
  await connection();
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    // tabelas do ERP ficam no schema "ligconstru" (precisa estar em Exposed schemas na Data API)
    db: { schema: "ligconstru" },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Component não grava cookie; o proxy renova a sessão.
        }
      },
    },
  });
}
