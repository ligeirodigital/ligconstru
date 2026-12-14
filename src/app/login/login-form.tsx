"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "./actions";

export function LoginForm({ next, initialMode }: { next?: string; initialMode: "entrar" | "cadastro" }) {
  const [mode, setMode] = useState(initialMode);
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "entrar" ? signIn : signUp, {});
  return (
    <form action={action} className="card space-y-4">
      <h1 className="text-xl font-semibold">{mode === "entrar" ? "Entrar" : "Criar conta grátis"}</h1>
      <input type="hidden" name="next" value={next ?? ""} />
      <div>
        <label className="label" htmlFor="email">E-mail</label>
        <input className="input" id="email" name="email" type="email" required autoComplete="email" />
      </div>
      <div>
        <label className="label" htmlFor="password">Senha</label>
        <input className="input" id="password" name="password" type="password" required minLength={mode === "cadastro" ? 8 : undefined}
          autoComplete={mode === "entrar" ? "current-password" : "new-password"} />
      </div>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.info && <p className="text-sm text-green-700">{state.info}</p>}
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Aguarde..." : mode === "entrar" ? "Entrar" : "Criar conta"}
      </button>
      <button type="button" className="w-full text-sm text-stone-600 underline"
        onClick={() => setMode(mode === "entrar" ? "cadastro" : "entrar")}>
        {mode === "entrar" ? "Não tem conta? Cadastre-se" : "Já tem conta? Entre"}
      </button>
    </form>
  );
}
