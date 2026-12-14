import type { Metadata } from "next";
import { supabaseConfigured } from "@/lib/supabase/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = typeof sp.next === "string" ? sp.next : undefined;
  const mode = sp.modo === "cadastro" ? "cadastro" : "entrar";
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-4">
      <p className="text-center text-lg font-bold text-brand-600">LigConstru</p>
      {!supabaseConfigured && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
          Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no .env.local.
        </p>
      )}
      <LoginForm next={next} initialMode={mode} />
    </main>
  );
}
