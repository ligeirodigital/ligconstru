"use client";

import { useActionState } from "react";
import { setNewPassword, type AuthState } from "@/app/login/actions";

export default function NovaSenhaPage() {
  const [state, action, pending] = useActionState<AuthState, FormData>(setNewPassword, {});
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-4 px-4">
      <p className="text-center text-lg font-bold text-brand-600">LigConstru</p>
      <form action={action} className="card space-y-4">
        <h1 className="text-xl font-semibold">Criar nova senha</h1>
        <div><label className="label" htmlFor="password">Nova senha</label><input className="input" id="password" name="password" type="password" minLength={8} required autoComplete="new-password" /></div>
        <div><label className="label" htmlFor="confirm">Repita a senha</label><input className="input" id="confirm" name="confirm" type="password" minLength={8} required autoComplete="new-password" /></div>
        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>Salvar senha</button>
      </form>
    </main>
  );
}
