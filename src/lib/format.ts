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

// O servidor roda em UTC; venda e caixa mostram sempre o horário de Brasília.
const TZ = "America/Sao_Paulo";

export function formatDateTime(d: string): string {
  return new Date(d).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Data de hoje em Brasília, AAAA-MM-DD. */
export function todayBR(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
}

/** Início e fim (exclusivo) de um dia em Brasília, para filtrar timestamptz. */
export function dayRangeBR(day: string): [string, string] {
  const start = new Date(`${day}T00:00:00-03:00`);
  return [start.toISOString(), new Date(start.getTime() + 864e5).toISOString()];
}
