"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function approve(form: FormData) {
  const token = String(form.get("token") ?? "");
  const supabase = await createClient();
  const { data } = await supabase.rpc("approve_public_quote", { p_token: token });
  redirect(`/o/${encodeURIComponent(token)}?aprovado=${data ? "1" : "0"}`);
}
