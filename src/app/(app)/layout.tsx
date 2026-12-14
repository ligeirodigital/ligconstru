import Link from "next/link";
import { Suspense } from "react";
import { getContext } from "@/lib/context";
import { signOut } from "@/app/login/actions";
import { NavLink } from "./nav-link";

const NAV = [
  { href: "/painel", label: "Painel" },
  { href: "/orcamentos", label: "Orçamentos" },
  { href: "/clientes", label: "Clientes e obras" },
  { href: "/produtos", label: "Produtos" },
  { href: "/estoque", label: "Estoque" },
];

async function TenantName() {
  const ctx = await getContext();
  return <>{ctx.tenantName}</>;
}

async function UserBox() {
  const ctx = await getContext();
  return (
    <form action={signOut} className="border-t border-stone-200 p-3">
      <p className="truncate pb-2 text-xs text-stone-500">{ctx.email} · {ctx.role}</p>
      <button className="btn-secondary w-full">Sair</button>
    </form>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen">
      <aside className="no-print flex w-56 shrink-0 flex-col border-r border-stone-200 bg-white">
        <Link href="/painel" className="px-5 py-4 text-lg font-bold text-brand-600">LigConstru</Link>
        <p className="truncate px-5 pb-3 text-xs text-stone-500"><Suspense fallback="…"><TenantName /></Suspense></p>
        <nav className="flex flex-1 flex-col gap-0.5 px-2">
          {NAV.map((n) => (
            <Suspense key={n.href} fallback={<Link href={n.href} className="rounded-md px-3 py-2 text-sm text-stone-700 hover:bg-stone-100">{n.label}</Link>}>
              <NavLink href={n.href}>{n.label}</NavLink>
            </Suspense>
          ))}
        </nav>
        <Suspense><UserBox /></Suspense>
      </aside>
      <main className="min-w-0 flex-1 p-6 print:p-0">{children}</main>
    </div>
  );
}
