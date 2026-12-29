export const STATUS_LABEL: Record<string, string> = {
  rascunho: "Rascunho",
  enviado: "Enviado",
  aprovado: "Aprovado",
  recusado: "Recusado",
  convertido: "Virou pedido",
  expirado: "Expirado",
};

export const STATUS_CLASS: Record<string, string> = {
  rascunho: "bg-stone-100 text-stone-700",
  enviado: "bg-blue-50 text-blue-700",
  aprovado: "bg-green-50 text-green-700",
  recusado: "bg-red-50 text-red-700",
  convertido: "bg-purple-50 text-purple-700",
  expirado: "bg-amber-50 text-amber-800",
};

/** Número no formato do WhatsApp (55 + DDD + número). */
export function whatsappNumber(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  return null;
}

export function whatsappLink(phone: string | null | undefined, text: string): string {
  const n = whatsappNumber(phone);
  return `https://wa.me/${n ?? ""}?text=${encodeURIComponent(text)}`;
}

/** Colunas de `quotes` que `quoteGrandTotal` precisa. */
export const QUOTE_TOTAL_SELECT = "discount_total, freight, quote_items(total)";

/** Mesma conta da view quote_totals, sem precisar buscar os totais de todos os orçamentos da empresa. */
export function quoteGrandTotal(q: { discount_total: unknown; freight: unknown; quote_items: { total: unknown }[] | null }): number {
  const items = (q.quote_items ?? []).reduce((s, i) => s + Number(i.total), 0);
  return items - Number(q.discount_total) + Number(q.freight);
}
