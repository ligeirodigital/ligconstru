"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { FileText, HardHat, LayoutDashboard, Menu, Package, Receipt, Settings, ShoppingCart, Wallet, Warehouse, X } from "lucide-react";

export const NAV = [
  { href: "/painel", label: "Painel", icon: LayoutDashboard },
  { href: "/pdv", label: "PDV", icon: ShoppingCart },
  { href: "/vendas", label: "Vendas", icon: Receipt },
  { href: "/caixa", label: "Caixa", icon: Wallet },
  { href: "/orcamentos", label: "Orçamentos", icon: FileText },
  { href: "/clientes", label: "Clientes e obras", icon: HardHat },
  { href: "/produtos", label: "Produtos", icon: Package },
  { href: "/estoque", label: "Estoque", icon: Warehouse },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

const base = "flex items-center gap-3 rounded-md px-3 py-2 text-sm";

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <>
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = path === href || path.startsWith(`${href}/`);
        return (
          <Link key={href} href={href} onClick={onNavigate}
            className={`${base} ${active ? "bg-brand-50 font-medium text-brand-700" : "text-stone-700 hover:bg-stone-100"}`}>
            <Icon size={18} /> {label}
          </Link>
        );
      })}
    </>
  );
}

/** Versão sem destaque de rota ativa, usada enquanto a navegação carrega. */
export function StaticNavLinks() {
  return (
    <>
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className={`${base} text-stone-700 hover:bg-stone-100`}>
          <Icon size={18} /> {label}
        </Link>
      ))}
    </>
  );
}

/** Barra superior com menu gaveta para celular e tablet. */
export function MobileNav({ footer }: { footer: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="no-print md:hidden">
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3">
        <Link href="/painel" className="text-lg font-bold text-brand-600">LigConstru</Link>
        <button type="button" className="btn-secondary px-2 py-1" onClick={() => setOpen(true)} aria-label="Abrir menu">
          <Menu size={20} />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 flex">
          <button type="button" className="flex-1 bg-black/40" aria-label="Fechar menu" onClick={() => setOpen(false)} />
          <div className="flex w-72 flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-lg font-bold text-brand-600">LigConstru</span>
              <button type="button" className="btn-secondary px-2 py-1" onClick={() => setOpen(false)} aria-label="Fechar menu"><X size={20} /></button>
            </div>
            <nav className="flex flex-1 flex-col gap-0.5 px-2"><NavLinks onNavigate={() => setOpen(false)} /></nav>
            {footer}
          </div>
        </div>
      )}
    </div>
  );
}
