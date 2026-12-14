// Conversão de unidades do varejo de construção.
// Regra central: todo estoque e preço base ficam na unidade base do produto;
// cada unidade de venda tem um fator = quantas unidades base cabem em 1 dela.
// Ex.: piso com base M2 e caixa de 2,16 m² => CX.factor = 2.16.

export type UnitKind = "contagem" | "linear" | "area" | "volume" | "massa";

export interface ProductUnit {
  unitId: string;
  code: string;
  factor: number;
  allowFraction: boolean;
}

const EPS = 1e-9;

/** Arredonda para n casas, evitando erros de ponto flutuante (0.1 + 0.2). */
export function round(value: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * f) / f;
}

/** Quantidade numa unidade -> unidade base. */
export function toBase(qty: number, factor: number): number {
  assertFactor(factor);
  return round(qty * factor, 6);
}

/** Quantidade na unidade base -> outra unidade (sem arredondar para embalagem). */
export function fromBase(qtyBase: number, factor: number): number {
  assertFactor(factor);
  return round(qtyBase / factor, 6);
}

/** Converte entre duas unidades do mesmo produto. */
export function convert(qty: number, fromFactor: number, toFactor: number): number {
  return fromBase(toBase(qty, fromFactor), toFactor);
}

/** Preço numa unidade a partir do preço da unidade base. */
export function priceFor(basePrice: number, factor: number): number {
  assertFactor(factor);
  return round(basePrice * factor, 2);
}

export interface MeasureResult {
  /** medida pedida já com a perda, na unidade base */
  neededBase: number;
  /** quantidade a vender na unidade escolhida (inteira se a unidade não aceita fração) */
  qty: number;
  /** quanto isso representa na unidade base */
  qtyBase: number;
  /** sobra em unidade base por causa do arredondamento da embalagem */
  leftoverBase: number;
}

/**
 * Calcula quanto vender a partir de uma medida da obra.
 * Ex.: 32 m² de piso, 10% de perda, caixa de 2,16 m² => 17 caixas (36,72 m²).
 */
export function quantityForMeasure(
  measureBase: number,
  unit: Pick<ProductUnit, "factor" | "allowFraction">,
  lossPct = 0,
): MeasureResult {
  if (!(measureBase > 0)) throw new Error("medida deve ser maior que zero");
  if (lossPct < 0 || lossPct > 100) throw new Error("perda deve estar entre 0 e 100%");
  assertFactor(unit.factor);
  const neededBase = round(measureBase * (1 + lossPct / 100), 6);
  const raw = neededBase / unit.factor;
  const qty = unit.allowFraction ? round(raw, 3) : Math.ceil(raw - EPS);
  const qtyBase = round(qty * unit.factor, 6);
  return { neededBase, qty, qtyBase, leftoverBase: round(qtyBase - neededBase, 6) };
}

/** Área (m²) a partir de comprimento x largura em metros. */
export function area(lengthM: number, widthM: number): number {
  return round(lengthM * widthM, 6);
}

/** Volume (m³) a partir de comprimento x largura x altura/espessura em metros. */
export function volume(lengthM: number, widthM: number, heightM: number): number {
  return round(lengthM * widthM * heightM, 6);
}

/** Valida se a quantidade é aceita na unidade (inteira quando não aceita fração). */
export function isValidQty(qty: number, allowFraction: boolean): boolean {
  if (!(qty > 0)) return false;
  return allowFraction || Math.abs(qty - Math.round(qty)) < EPS;
}

/** Mostra uma quantidade base também na melhor embalagem: "194,4 m² (90 CX)". */
export function describeInUnits(qtyBase: number, baseCode: string, units: ProductUnit[]): string {
  const base = `${formatQty(qtyBase)} ${baseCode}`;
  const packs = units
    .filter((u) => u.factor > 1 + EPS)
    .sort((a, b) => b.factor - a.factor);
  if (!packs.length) return base;
  const p = packs[0];
  const n = qtyBase / p.factor;
  const whole = Math.floor(n + EPS);
  const rest = round(qtyBase - whole * p.factor, 6);
  if (whole === 0) return base;
  const restTxt = Math.abs(rest) > EPS ? ` + ${formatQty(rest)} ${baseCode}` : "";
  return `${base} (${whole} ${p.code}${restTxt})`;
}

export function formatQty(n: number, maxDecimals = 3): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: maxDecimals });
}

export function formatMoney(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function assertFactor(factor: number) {
  if (!(factor > 0) || !Number.isFinite(factor)) throw new Error("fator de conversão inválido");
}
