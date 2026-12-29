import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can, getContext } from "@/lib/context";
import { createClient } from "@/lib/supabase/server";
import { SESSION_SELECT, memberNames, type CashSession } from "@/lib/cash";
import { formatDateTime } from "@/lib/format";
import { PrintButton } from "@/app/(app)/orcamentos/print-button";
import { SessionDetail } from "../session-detail";

export const metadata: Metadata = { title: "Conferência de caixa" };

export default async function CaixaDetalhePage({ params }: PageProps<"/caixa/[id]">) {
  const { id } = await params;
  const ctx = await getContext();
  const supabase = await createClient();
  const [{ data }, names] = await Promise.all([
    supabase.from("cash_sessions").select(SESSION_SELECT).eq("id", id).eq("tenant_id", ctx.tenantId).maybeSingle(),
    memberNames(ctx.tenantId),
  ]);
  const session = data as CashSession | null;
  const allowed = session && (can(ctx.role, "admin") || session.opened_by === ctx.userId);
  if (!session || !allowed) notFound();

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/caixa" className="no-print text-sm text-stone-600 hover:underline">← Caixa</Link>
          <h1 className="text-2xl font-semibold">Caixa #{session.number}</h1>
          <p className="text-sm text-stone-600">
            {names.get(session.opened_by) ?? "Operador"} · aberto em {formatDateTime(session.opened_at)}
            {session.closed_at ? ` · fechado em ${formatDateTime(session.closed_at)}` : " · ainda aberto"}
          </p>
        </div>
        <div className="no-print flex gap-2"><PrintButton /></div>
      </div>
      <SessionDetail session={session} editable />
    </>
  );
}
