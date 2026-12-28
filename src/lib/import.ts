// Importação de produtos a partir de planilha (CSV exportado do Excel/Google Planilhas).
// Colunas aceitas (cabeçalho obrigatório, ordem livre, sem acento ou com):
//   codigo, descricao, unidade, preco, custo, ncm, ean, marca, perda,
//   embalagem, fator, estoque
// "embalagem" + "fator" criam a unidade de venda extra (ex.: CX com fator 2,16 para piso em M2).

export interface ImportRow {
  line: number;
  sku: string;
  name: string;
  unit: string;
  price: number;
  cost: number;
  ncm: string | null;
  ean: string | null;
  brand: string | null;
  lossPct: number;
  packUnit: string | null;
  packFactor: number | null;
  stock: number;
}

export interface ImportResult {
  rows: ImportRow[];
  errors: { line: number; message: string }[];
}

const ALIASES: Record<string, keyof Omit<ImportRow, "line">> = {
  codigo: "sku", cod: "sku", sku: "sku", referencia: "sku",
  descricao: "name", nome: "name", produto: "name",
  unidade: "unit", un: "unit", und: "unit",
  preco: "price", precovenda: "price", venda: "price",
  custo: "cost", precocusto: "cost",
  ncm: "ncm",
  ean: "ean", codigodebarras: "ean", gtin: "ean",
  marca: "brand",
  perda: "lossPct",
  embalagem: "packUnit",
  fator: "packFactor", conteudo: "packFactor",
  estoque: "stock", saldo: "stock", quantidade: "stock",
};

function normalizeHeader(h: string): string {
  return h.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
}

/** Divide uma linha respeitando aspas ("a;b" fica junto). */
export function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (ch === sep && !quoted) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** Número no formato brasileiro ou americano: "1.234,56", "1234.56", "59,9". */
export function parseNumber(v: string | undefined): number {
  if (v == null) return NaN;
  let s = v.replace(/[R$\s]/g, "");
  if (!s) return NaN;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  return Number(s);
}

export function parseProductsCsv(text: string, knownUnits: Set<string>): ImportResult {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const headerIdx = lines.findIndex((l) => l.trim());
  if (headerIdx < 0) return { rows: [], errors: [{ line: 0, message: "Arquivo vazio." }] };
  const headerLine = lines[headerIdx];
  const sep = (headerLine.match(/;/g)?.length ?? 0) >= (headerLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const headers = splitLine(headerLine, sep).map((h) => ALIASES[normalizeHeader(h)]);
  if (!headers.includes("sku") || !headers.includes("name") || !headers.includes("unit")) {
    return { rows: [], errors: [{ line: headerIdx + 1, message: "O cabeçalho precisa ter as colunas codigo, descricao e unidade." }] };
  }

  const rows: ImportRow[] = [];
  const errors: ImportResult["errors"] = [];
  const seen = new Set<string>();

  for (let i = headerIdx + 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const line = i + 1;
    const cells = splitLine(lines[i], sep);
    const get = (k: keyof Omit<ImportRow, "line">) => {
      const idx = headers.indexOf(k);
      return idx >= 0 ? (cells[idx] ?? "").trim() : "";
    };
    const sku = get("sku");
    const name = get("name");
    const unit = get("unit").toUpperCase().replace("²", "2").replace("³", "3");
    const problems: string[] = [];
    if (!sku) problems.push("código vazio");
    if (!name) problems.push("descrição vazia");
    if (!knownUnits.has(unit)) problems.push(`unidade "${get("unit")}" não reconhecida`);
    if (sku && seen.has(sku.toLowerCase())) problems.push("código repetido na planilha");

    const price = get("price") ? parseNumber(get("price")) : 0;
    const cost = get("cost") ? parseNumber(get("cost")) : 0;
    const lossPct = get("lossPct") ? parseNumber(get("lossPct").replace("%", "")) : 0;
    const stock = get("stock") ? parseNumber(get("stock")) : 0;
    if (!(price >= 0)) problems.push("preço inválido");
    if (!(cost >= 0)) problems.push("custo inválido");
    if (!(lossPct >= 0 && lossPct <= 100)) problems.push("perda deve estar entre 0 e 100");
    if (!(stock >= 0)) problems.push("estoque inválido");

    const ncm = get("ncm").replace(/\D/g, "") || null;
    if (ncm && ncm.length !== 8) problems.push("NCM deve ter 8 dígitos");
    const ean = get("ean").replace(/\D/g, "") || null;

    const packRaw = get("packUnit").toUpperCase();
    const packUnit = packRaw || null;
    const packFactor = get("packFactor") ? parseNumber(get("packFactor")) : null;
    if (packUnit && !knownUnits.has(packUnit)) problems.push(`embalagem "${packRaw}" não reconhecida`);
    if (packUnit && !(packFactor && packFactor > 0)) problems.push("informe o fator da embalagem");
    if (packUnit && packUnit === unit) problems.push("embalagem igual à unidade base");

    if (problems.length) {
      errors.push({ line, message: problems.join("; ") });
      continue;
    }
    seen.add(sku.toLowerCase());
    rows.push({ line, sku, name, unit, price, cost, ncm, ean, brand: get("brand") || null, lossPct, packUnit, packFactor, stock });
  }
  return { rows, errors };
}

export const CSV_TEMPLATE = [
  "codigo;descricao;unidade;preco;custo;ncm;embalagem;fator;perda;estoque",
  "PISO6060;Porcelanato 60x60 acetinado;M2;59,90;38,00;69072100;CX;2,16;10;216",
  "ARG20;Argamassa AC-II 20 kg;SC;32,90;21,50;32149000;;;;80",
  "AREIA;Areia média;M3;140,00;95,00;25059000;;;5;12",
  "FIO25;Cabo flexível 2,5 mm;M;2,79;1,60;85444900;RL;100;;1500",
].join("\n");
