// Pix estático (BR Code do Banco Central): gera o "copia e cola" com valor, sem depender de banco ou provedor.
// O sistema não recebe confirmação: quem está no caixa confere o recebimento no app do banco.

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, "0")}${value}`;

/** Só letras sem acento, números e espaço, no tamanho máximo do campo. */
function clean(s: string, max: number): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
}

/** CRC-16/CCITT-FALSE, exigido no fim do código. */
export function crc16(s: string): string {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function cpfOk(d: string): boolean {
  if (/^(\d)\1+$/.test(d)) return false;
  const dv = (n: number) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Number(d[i]) * (n + 1 - i);
    return ((sum * 10) % 11) % 10;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/**
 * Deixa a chave no formato do Pix: e-mail, chave aleatória, CNPJ, CPF ou telefone (+55...).
 * Devolve null se não parecer uma chave. Onze dígitos são CPF quando o dígito verificador confere; senão, celular.
 */
export function normalizePixKey(raw: string): string | null {
  const s = raw.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return s.length <= 77 ? s.toLowerCase() : null;
  if (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(s)) return s.toLowerCase();
  if (!/^[+\d\s().\-/]+$/.test(s)) return null;
  const d = s.replace(/\D/g, "");
  if (s.startsWith("+")) return /^55\d{10,11}$/.test(d) ? `+${d}` : null;
  if (d.length === 14) return d;
  if (d.length === 11) return !s.includes("(") && cpfOk(d) ? d : /^\d\d9/.test(d) ? `+55${d}` : null;
  if (d.length === 10) return `+55${d}`;
  if (d.length === 13 && d.startsWith("55")) return `+${d}`;
  return null;
}

export function pixPayload({ key, name, city, amount }: { key: string; name: string; city: string; amount: number }): string {
  const body =
    field("00", "01") +
    field("26", field("00", "br.gov.bcb.pix") + field("01", key)) +
    field("52", "0000") +
    field("53", "986") +
    field("54", amount.toFixed(2)) +
    field("58", "BR") +
    field("59", clean(name, 25) || "LOJA") +
    field("60", clean(city, 15) || "BRASIL") +
    field("62", field("05", "***")) +
    "6304";
  return body + crc16(body);
}
