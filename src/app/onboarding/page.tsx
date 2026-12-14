"use client";

import { useActionState } from "react";
import { createCompany } from "./actions";

export default function OnboardingPage() {
  const [state, action, pending] = useActionState(createCompany, {});
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <form action={action} className="card space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Cadastre sua loja</h1>
          <p className="text-sm text-stone-600">Criamos a loja com dois locais de estoque: Loja e Depósito.</p>
        </div>
        <div>
          <label className="label" htmlFor="name">Nome da empresa</label>
          <input className="input" id="name" name="name" required placeholder="Ex.: Casa do Construtor Silva" />
        </div>
        <div>
          <label className="label" htmlFor="cnpj">CNPJ (opcional)</label>
          <input className="input" id="cnpj" name="cnpj" inputMode="numeric" />
        </div>
        <div>
          <label className="label" htmlFor="store">Nome da loja</label>
          <input className="input" id="store" name="store" placeholder="Loja principal" />
        </div>
        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Criando..." : "Criar loja"}</button>
      </form>
    </main>
  );
}
