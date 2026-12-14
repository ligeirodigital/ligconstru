import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 px-6">
      <p className="text-sm font-semibold uppercase tracking-wide text-brand-600">LigConstru</p>
      <h1 className="text-4xl font-bold leading-tight">
        Orçamento por medida, estoque em vários locais e entrega na obra, num sistema só.
      </h1>
      <p className="text-lg text-stone-600">
        Gestão na nuvem para lojas de material de construção: converta m², metro e m³ em caixas,
        barras e sacos sem erro, e mande o orçamento pelo WhatsApp em segundos.
      </p>
      <div className="flex gap-3">
        <Link href="/login?modo=cadastro" className="btn-primary">Começar grátis</Link>
        <Link href="/login" className="btn-secondary">Entrar</Link>
      </div>
    </main>
  );
}
