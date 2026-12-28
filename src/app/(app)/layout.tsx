import Link from "next/link";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { getContext } from "@/lib/context";
import { signOut } from "@/app/login/actions";
import { MobileNav, NavLinks, StaticNavLinks } from "./nav-link";

const ROLE_LABEL: Record<string, string> = { dono: "Dono", gerente: "Gerente", vendedor: "Vendedor", caixa: "Caixa", estoquista: "Estoquista" };

async function TenantName() {
  const ctx = await getContext();
  return <>{ctx.tenantName}</>;
}

async function UserBox() {
  const ctx = await getContext();
  return (
    <form action={signOut} className="border-t border-stone-200 p-3">
      <p className="truncate text-xs font-medium text-stone-700">{ctx.email}</p>
      <p className="pb-2 text-xs text-stone-500">{ROLE_LABEL[ctx.role] ?? ctx.role}</p>
      <button className="btn-secondary w-full"><LogOut size={16} /> Sair</button>
    </form>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  const footer = <Suspense><UserBox /></Suspense>;
  return (
    <div className="min-h-screen md:flex">
      <Suspense fallback={null}><MobileNav footer={footer} /></Suspense>
      <aside className="no-print sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-stone-200 bg-white md:flex">
        <Link href="/painel" className="px-5 pt-4 text-lg font-bold text-brand-600">LigConstru</Link>
        <p className="truncate px-5 pb-4 text-xs text-stone-500"><Suspense fallback="…"><TenantName /></Suspense></p>
        <nav className="flex flex-1 flex-col gap-0.5 px-2">
          <Suspense fallback={<StaticNavLinks />}><NavLinks /></Suspense>
        </nav>
        {footer}
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6 print:p-0">{children}</main>
    </div>
  );
}
