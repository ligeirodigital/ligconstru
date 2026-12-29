// Cálculos do PDV. O banco (finalize_sale) refaz tudo; aqui é só para mostrar o mesmo valor na tela.

export type PaymentMethod = "dinheiro" | "pix" | "debito" | "credito";

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  debito: "Cartão de débito",
  credito: "Cartão de crédito",
};

/** Arredonda para centavos igual ao numeric do Postgres (meio para cima, sem ruído de ponto flutuante). */
export function money(n: number): number {
  return Math.round(Number((n * 100).toPrecision(13))) / 100;
}

export function unitPrice(basePrice: number, factor: number): number {
  return money(basePrice * factor);
}

export function lineTotal(qty: number, price: number, discountPct = 0): number {
  return money(qty * price * (1 - discountPct / 100));
}

export interface PaymentLine {
  method: PaymentMethod;
  /** valor informado; null = o que faltar para fechar a venda */
  value: number | null;
  installments?: number;
}

export interface Settled {
  payments: { method: PaymentMethod; amount: number; received: number | null; installments: number }[];
  /** quanto ainda falta pagar */
  missing: number;
  /** quanto passou do total em Pix ou cartão (não dá troco) */
  excess: number;
  change: number;
}

/** Distribui o total entre as formas de pagamento. Só dinheiro gera troco. */
export function settle(total: number, lines: PaymentLine[]): Settled {
  let left = money(total);
  const amounts = new Array<number>(lines.length).fill(0);
  const take = (i: number, v: number) => {
    amounts[i] = money(v);
    left = money(left - amounts[i]);
  };
  // 1º valores digitados em Pix/cartão, 2º dinheiro digitado (até o que falta), 3º linha em branco leva o resto
  lines.forEach((l, i) => { if (l.method !== "dinheiro" && l.value !== null) take(i, Math.max(0, l.value)); });
  lines.forEach((l, i) => { if (l.method === "dinheiro" && l.value !== null) take(i, Math.min(Math.max(0, l.value), Math.max(0, left))); });
  lines.forEach((l, i) => { if (l.value === null && left > 0) take(i, left); });

  let change = 0;
  const payments: Settled["payments"] = [];
  lines.forEach((l, i) => {
    if (!(amounts[i] > 0)) return;
    const received = l.method === "dinheiro" && l.value !== null ? money(l.value) : null;
    if (received !== null) change = money(change + received - amounts[i]);
    payments.push({ method: l.method, amount: amounts[i], received, installments: l.method === "credito" ? l.installments ?? 1 : 1 });
  });
  return { payments, missing: Math.max(0, left), excess: Math.max(0, money(-left)), change };
}
