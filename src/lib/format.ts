/** Aceita "2,16", "2.16" e "1.234,56". */
export function parseDecimal(v: FormDataEntryValue | string | null | undefined): number {
  if (v == null) return NaN;
  let s = String(v).trim();
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s);
}

export function str(v: FormDataEntryValue | null): string | null {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : null;
}

export function formatDate(d: string | Date): string {
  const date = typeof d === "string" ? new Date(d.length === 10 ? `${d}T12:00:00` : d) : d;
  return date.toLocaleDateString("pt-BR");
}
