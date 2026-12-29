"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2, Minus, Plus, Search, Trash2, X } from "lucide-react";
import { formatMoney, formatQty, isValidQty } from "@/lib/units";
import { parseDecimal } from "@/lib/format";
import { METHOD_LABEL, lineTotal, money, settle, unitPrice, type PaymentMethod } from "@/lib/pdv";
import { finalizeSale } from "./actions";
import { PixQr } from "./pix-qr";

interface UnitOption { id: string; code: string; factor: number; allowFraction: boolean }

interface Found {
  id: string; sku: string; name: string; brand: string | null; base_code: string;
  sale_price: number; stock: number; exact_unit_id: string | null; exact: boolean; units: UnitOption[];
}

interface CartItem { key: string; product: Found; unitId: string; qty: string; discount: string }
interface PayLine { id: number; method: PaymentMethod; value: string; installments: number }
interface Customer { id: string; name: string; document: string | null; phone: string | null }

export interface QuoteSale {
  id: string; number: number; customer: string; discount: number; freight: number;
  items: { id: string; name: string; code: string; qty: number; price: number; discountPct: number; total: number }[];
}

interface Props {
  tenantId: string;
  session: { id: string; number: number };
  locations: { id: string; name: string }[];
  defaultLocation: string;
  pix: { key: string; name: string; city: string } | null;
  quote: QuoteSale | null;
}

const METHODS: PaymentMethod[] = ["dinheiro", "pix", "debito", "credito"];

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (res.redirected) throw new Error("Sua sessão expirou. Entre de novo.");
  if (!res.ok) throw new Error("Falha na busca. Confira a internet.");
  return res.json();
}

const unitOf = (i: CartItem) => i.product.units.find((u) => u.id === i.unitId) ?? i.product.units[0];

function lineOf(i: CartItem) {
  const unit = unitOf(i);
  const qty = parseDecimal(i.qty);
  const discount = i.discount.trim() ? parseDecimal(i.discount) : 0;
  const price = unitPrice(i.product.sale_price, unit.factor);
  const valid = isValidQty(qty, unit.allowFraction) && discount >= 0 && discount <= 100;
  return { unit, qty, discount, price, valid, total: valid ? lineTotal(qty, price, discount) : 0 };
}

export function Pdv({ tenantId, session, locations, defaultLocation, pix, quote }: Props) {
  const [location, setLocation] = useState(defaultLocation);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [discountText, setDiscountText] = useState("");
  const [pays, setPays] = useState<PayLine[]>([{ id: 0, method: "dinheiro", value: "", installments: 1 }]);
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ id: string; number: number; total: number; change: number } | null>(null);
  const [pending, start] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  // uma chave por venda: se a resposta se perder e a pessoa clicar de novo, não vende duas vezes
  const saleKey = useRef<string | null>(null);

  const lines = cart.map((i) => ({ item: i, ...lineOf(i) }));
  const itemsTotal = quote ? money(quote.items.reduce((s, i) => s + i.total, 0)) : money(lines.reduce((s, l) => s + l.total, 0));
  const discount = quote ? quote.discount : discountText.trim() ? money(parseDecimal(discountText)) : 0;
  const discountOk = discount >= 0 && discount <= itemsTotal;
  const total = discountOk ? money(itemsTotal - discount + (quote?.freight ?? 0)) : 0;
  const paysOk = pays.every((p) => !p.value.trim() || parseDecimal(p.value) >= 0);
  const settled = settle(total, pays.map((p) => ({ method: p.method, value: p.value.trim() ? parseDecimal(p.value) || 0 : null, installments: p.installments })));
  const hasItems = quote ? quote.items.length > 0 : cart.length > 0;
  const ready = hasItems && lines.every((l) => l.valid) && discountOk && total > 0 && paysOk && settled.missing === 0 && settled.excess === 0;
  const pixAmount = money(settled.payments.filter((p) => p.method === "pix").reduce((s, p) => s + p.amount, 0));

  const add = useCallback((p: Found, unitId?: string) => {
    if (!p.units.length) { setError(`${p.name} não tem unidade de venda.`); return; }
    const unit = unitId ?? p.exact_unit_id ?? p.units.at(-1)!.id;
    setError("");
    setCart((c) => {
      const same = c.find((i) => i.product.id === p.id && i.unitId === unit);
      if (same) return c.map((i) => (i === same ? { ...i, qty: formatQty((parseDecimal(i.qty) || 0) + 1).replace(/\./g, "") } : i));
      return [...c, { key: crypto.randomUUID(), product: p, unitId: unit, qty: "1", discount: "" }];
    });
  }, []);

  const patch = (key: string, p: Partial<CartItem>) => setCart((c) => c.map((i) => (i.key === key ? { ...i, ...p } : i)));
  const step = (l: (typeof lines)[number], d: number) => patch(l.item.key, { qty: formatQty(Math.max(1, (l.qty || 0) + d)).replace(/\./g, "") });

  const finish = () => {
    if (!ready || pending) return;
    setError("");
    saleKey.current ??= crypto.randomUUID();
    const key = saleKey.current;
    const change = settled.change;
    start(async () => {
      try {
        const r = await finalizeSale({
          key, sessionId: session.id, locationId: location,
          items: lines.map((l) => ({ product_id: l.item.product.id, unit_id: l.unit.id, qty: l.qty, discount_pct: l.discount })),
          payments: settled.payments,
          customerId: customer?.id ?? null,
          customerName: customer ? null : customerName.trim() || null,
          discount, quoteId: quote?.id ?? null,
        });
        if ("error" in r) setError(r.error);
        // venda de orçamento: a página recarrega já no cupom
        else if (!quote) setDone({ ...r, change });
      } catch {
        setError("A internet falhou no meio do envio. Clique em finalizar de novo: a venda não será duplicada.");
      }
    });
  };

  const reset = () => {
    saleKey.current = null;
    setCart([]); setCustomer(null); setCustomerName(""); setDiscountText("");
    setPays([{ id: 0, method: "dinheiro", value: "", installments: 1 }]);
    setDone(null); setError("");
  };

  // F2 busca, F9 finaliza
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "F9") { e.preventDefault(); if (!done) finish(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (done) {
    return (
      <div className="card mx-auto mt-8 max-w-md space-y-4 text-center">
        <CheckCircle2 className="mx-auto text-green-600" size={48} />
        <div>
          <h1 className="text-xl font-semibold">Venda #{done.number} concluída</h1>
          <p className="text-stone-600">{formatMoney(done.total)}</p>
        </div>
        {done.change > 0 && <p className="rounded-md bg-amber-50 p-4 text-2xl font-semibold text-amber-800">Troco: {formatMoney(done.change)}</p>}
        <div className="flex justify-center gap-2">
          <Link href={`/vendas/${done.id}`} className="btn-secondary">Ver cupom</Link>
          <button type="button" className="btn-primary" onClick={reset} autoFocus>Nova venda</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{quote ? `Vender orçamento #${quote.number}` : "PDV"}</h1>
          <p className="text-sm text-stone-600">Caixa #{session.number} aberto{!quote && " · F2 busca · F9 finaliza"}</p>
        </div>
        <div className="flex items-center gap-2">
          {locations.length > 1 && (
            <label className="flex items-center gap-2 text-sm text-stone-600">Sai de
              <select className="input w-auto" value={location} onChange={(e) => setLocation(e.target.value)}>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
          )}
          <Link href="/caixa" className="btn-secondary">Caixa</Link>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-4">
          {!quote && <ProductSearch tenantId={tenantId} location={location} inputRef={searchRef} onPick={add} />}

          <section className="card overflow-x-auto p-0">
            <table className="table">
              <thead>
                <tr><th>Produto</th><th>Qtd.</th><th>Unidade</th><th className="text-right">Preço</th><th>Desc. %</th><th className="text-right">Total</th><th /></tr>
              </thead>
              <tbody>
                {quote?.items.map((i) => (
                  <tr key={i.id}>
                    <td className="font-medium">{i.name}</td><td>{formatQty(i.qty)}</td><td>{i.code}</td>
                    <td className="text-right tabular-nums">{formatMoney(i.price)}</td><td>{i.discountPct ? formatQty(i.discountPct) : ""}</td>
                    <td className="text-right font-medium tabular-nums">{formatMoney(i.total)}</td><td />
                  </tr>
                ))}
                {lines.map((l) => {
                  const p = l.item.product;
                  // soma as linhas do mesmo produto (ex.: caixas e m² avulso) para comparar com o saldo
                  const used = lines.filter((x) => x.item.product.id === p.id).reduce((s, x) => s + (x.qty || 0) * x.unit.factor, 0);
                  return (
                    <tr key={l.item.key}>
                      <td className="min-w-44">
                        <p className="font-medium">{p.name}</p>
                        <p className="text-xs text-stone-500">{p.sku}{l.unit.factor !== 1 && l.qty > 0 ? ` · ${formatQty(l.qty * l.unit.factor)} ${p.base_code}` : ""}</p>
                        {used > p.stock + 1e-6 && <p className="text-xs text-amber-800">Saldo {formatQty(p.stock)} {p.base_code}: vai ficar negativo</p>}
                        {!l.valid && <p className="text-xs text-red-700">{l.qty > 0 && !l.unit.allowFraction && !Number.isInteger(l.qty) ? `${l.unit.code} não aceita fração` : "Confira quantidade e desconto"}</p>}
                      </td>
                      <td>
                        <div className="flex items-center gap-1">
                          <button type="button" className="btn-secondary px-2 py-1" aria-label="Diminuir" onClick={() => step(l, -1)}><Minus size={14} /></button>
                          <input className="input w-16 px-2 py-1 text-center" aria-label={`Quantidade de ${p.name}`} inputMode="decimal" value={l.item.qty} onChange={(e) => patch(l.item.key, { qty: e.target.value })} />
                          <button type="button" className="btn-secondary px-2 py-1" aria-label="Aumentar" onClick={() => step(l, 1)}><Plus size={14} /></button>
                        </div>
                      </td>
                      <td>
                        <select className="input w-20 px-2 py-1" aria-label={`Unidade de ${p.name}`} value={l.unit.id} onChange={(e) => patch(l.item.key, { unitId: e.target.value })}>
                          {p.units.map((u) => <option key={u.id} value={u.id}>{u.code}</option>)}
                        </select>
                      </td>
                      <td className="text-right tabular-nums">{formatMoney(l.price)}</td>
                      <td><input className="input w-16 px-2 py-1 text-center" aria-label={`Desconto de ${p.name}`} inputMode="decimal" placeholder="0" value={l.item.discount} onChange={(e) => patch(l.item.key, { discount: e.target.value })} /></td>
                      <td className="text-right font-medium tabular-nums">{formatMoney(l.total)}</td>
                      <td><button type="button" className="btn-danger px-2 py-1" aria-label={`Remover ${p.name}`} onClick={() => setCart((c) => c.filter((i) => i.key !== l.item.key))}><Trash2 size={16} /></button></td>
                    </tr>
                  );
                })}
                {!hasItems && <tr><td colSpan={7} className="py-10 text-center text-stone-500">Busque um produto ou passe o leitor de código de barras.</td></tr>}
              </tbody>
            </table>
          </section>
        </div>

        <section className="card space-y-4 xl:sticky xl:top-6">
          {quote
            ? <p className="text-sm"><span className="text-stone-500">Cliente:</span> {quote.customer}</p>
            : <CustomerPicker tenantId={tenantId} customer={customer} name={customerName} onName={setCustomerName} onPick={setCustomer} />}

          <div className="space-y-1 border-t border-stone-200 pt-3 text-sm">
            <p className="flex justify-between"><span>Itens</span><span className="tabular-nums">{formatMoney(itemsTotal)}</span></p>
            {quote ? (
              <>
                {quote.discount > 0 && <p className="flex justify-between"><span>Desconto</span><span className="tabular-nums">- {formatMoney(quote.discount)}</span></p>}
                {quote.freight > 0 && <p className="flex justify-between"><span>Frete</span><span className="tabular-nums">{formatMoney(quote.freight)}</span></p>}
              </>
            ) : (
              <label className="flex items-center justify-between gap-3">Desconto (R$)
                <input className="input w-28 px-2 py-1 text-right" inputMode="decimal" placeholder="0,00" value={discountText} onChange={(e) => setDiscountText(e.target.value)} />
              </label>
            )}
            {!discountOk && <p className="text-red-700">O desconto não pode passar do valor dos itens.</p>}
            <p className="flex items-baseline justify-between pt-2 text-lg font-semibold"><span>Total</span><span className="text-3xl tabular-nums">{formatMoney(total)}</span></p>
          </div>

          <div className="space-y-3 border-t border-stone-200 pt-3">
            <p className="text-sm font-medium">Pagamento</p>
            {pays.map((p) => {
              const upd = (x: Partial<PayLine>) => setPays((ps) => ps.map((y) => (y.id === p.id ? { ...y, ...x } : y)));
              return (
                <div key={p.id} className="flex flex-wrap items-center gap-2">
                  <select className="input w-auto flex-1" aria-label="Forma de pagamento" value={p.method} onChange={(e) => upd({ method: e.target.value as PaymentMethod })}>
                    {METHODS.filter((m) => m !== "dinheiro" || p.method === m || !pays.some((x) => x.method === m)).map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                  </select>
                  <input className="input w-28 text-right" aria-label={p.method === "dinheiro" ? "Valor recebido" : "Valor"} inputMode="decimal"
                    placeholder={p.method === "dinheiro" ? "Recebido" : "O restante"} value={p.value} onChange={(e) => upd({ value: e.target.value })} />
                  {pays.length > 1 && <button type="button" className="btn-danger px-2" aria-label="Remover pagamento" onClick={() => setPays((ps) => ps.filter((y) => y.id !== p.id))}><X size={16} /></button>}
                  {p.method === "credito" && (
                    <select className="input" aria-label="Parcelas" value={p.installments} onChange={(e) => upd({ installments: Number(e.target.value) })}>
                      {Array.from({ length: 12 }, (_, n) => <option key={n} value={n + 1}>{n === 0 ? "À vista" : `${n + 1} vezes`}</option>)}
                    </select>
                  )}
                </div>
              );
            })}
            {pays.length < 4 && (
              <button type="button" className="text-sm text-brand-700 hover:underline"
                onClick={() => setPays((ps) => [...ps, { id: Math.max(...ps.map((x) => x.id)) + 1, method: ps.some((x) => x.method === "pix") ? "debito" : "pix", value: "", installments: 1 }])}>
                + Dividir em outra forma
              </button>
            )}
            {total > 0 && settled.missing > 0 && <p className="text-sm font-medium text-amber-800">Falta {formatMoney(settled.missing)}</p>}
            {settled.excess > 0 && <p className="text-sm font-medium text-red-700">Pix e cartão passam {formatMoney(settled.excess)} do total.</p>}
            {!paysOk && <p className="text-sm text-red-700">Valor de pagamento inválido.</p>}
            {settled.change > 0 && <p className="flex justify-between rounded-md bg-amber-50 px-3 py-2 font-semibold text-amber-800"><span>Troco</span><span>{formatMoney(settled.change)}</span></p>}
            {pixAmount > 0 && (pix
              ? <PixQr pix={pix} amount={pixAmount} />
              : <p className="text-xs text-stone-500">Cadastre a chave Pix em <Link className="underline" href="/configuracoes">Configurações</Link> para mostrar o QR Code aqui.</p>)}
            {pays.some((p) => p.method === "debito" || p.method === "credito") && <p className="text-xs text-stone-500">Passe o cartão na maquininha antes de finalizar.</p>}
          </div>

          {error && <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button type="button" className="btn-primary w-full py-3 text-base" disabled={!ready || pending} onClick={finish}>
            {pending ? "Finalizando..." : "Finalizar venda"}
          </button>
        </section>
      </div>
    </div>
  );
}

function ProductSearch({ tenantId, location, inputRef, onPick }: {
  tenantId: string; location: string; inputRef: React.RefObject<HTMLInputElement | null>; onPick: (p: Found) => void;
}) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState<Found[]>([]);
  const [shownFor, setShownFor] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [msg, setMsg] = useState("");
  const abort = useRef<AbortController | null>(null);

  const search = useCallback(async (q: string): Promise<Found[] | null> => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      const rows = await getJson<Found[]>(`/pdv/busca?${new URLSearchParams({ empresa: tenantId, local: location, q })}`, ctl.signal);
      const found = rows.map((r) => ({ ...r, sale_price: Number(r.sale_price), stock: Number(r.stock), units: r.units.map((u) => ({ ...u, factor: Number(u.factor) })) }));
      setMsg("");
      return found;
    } catch (e) {
      if (!ctl.signal.aborted) setMsg(e instanceof Error ? e.message : "Falha na busca.");
      return null;
    }
  }, [tenantId, location]);

  useEffect(() => {
    const q = term.trim();
    if (!q) return;
    const t = setTimeout(async () => {
      const found = await search(q);
      if (found) { setResults(found); setShownFor(q); setActive(0); }
    }, 180);
    return () => clearTimeout(t);
  }, [term, search]);

  const pick = (p: Found) => {
    onPick(p);
    abort.current?.abort();
    setTerm(""); setResults([]); setShownFor(null);
    inputRef.current?.focus();
  };

  // O leitor de código de barras digita rápido e manda Enter antes de a lista chegar: busca na hora.
  const enter = async () => {
    const q = term.trim();
    if (!q) return;
    if (shownFor === q && results[active]) { pick(results[active]); return; }
    const found = await search(q);
    if (!found) return;
    if (found[0]?.exact || found.length === 1) { pick(found[0]); return; }
    setResults(found); setShownFor(q); setActive(0);
  };

  const open = shownFor !== null && term.trim() !== "";
  return (
    <div className="relative">
      <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
      <input ref={inputRef} className="input py-3 pl-10 text-base" autoFocus autoComplete="off" aria-label="Buscar produto"
        placeholder="Nome, código ou código de barras" value={term}
        onChange={(e) => { setTerm(e.target.value); if (!e.target.value.trim()) { setResults([]); setShownFor(null); } }}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); void enter(); }
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Escape") { setTerm(""); setResults([]); setShownFor(null); }
        }} />
      {msg && <p className="pt-1 text-sm text-red-700">{msg}</p>}
      {open && (
        <ul className="absolute z-20 mt-1 max-h-96 w-full overflow-auto rounded-md border border-stone-200 bg-white shadow-lg">
          {results.map((p, n) => (
            <li key={p.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)} onMouseEnter={() => setActive(n)}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm ${n === active ? "bg-brand-50" : ""}`}>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="text-xs text-stone-500">{p.sku}{p.brand ? ` · ${p.brand}` : ""}</span>
                </span>
                <span className="whitespace-nowrap text-right">
                  <span className="block font-medium">{formatMoney(p.sale_price)}/{p.base_code}</span>
                  <span className={`text-xs ${p.stock > 0 ? "text-stone-500" : "text-red-700"}`}>saldo {formatQty(p.stock)} {p.base_code}</span>
                </span>
              </button>
            </li>
          ))}
          {!results.length && <li className="px-3 py-3 text-sm text-stone-500">Nenhum produto encontrado.</li>}
        </ul>
      )}
    </div>
  );
}

function CustomerPicker({ tenantId, customer, name, onName, onPick }: {
  tenantId: string; customer: Customer | null; name: string; onName: (s: string) => void; onPick: (c: Customer | null) => void;
}) {
  const [found, setFound] = useState<Customer[]>([]);
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    const q = name.trim();
    if (customer || q.length < 2) return;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      getJson<Customer[]>(`/pdv/clientes?${new URLSearchParams({ empresa: tenantId, q })}`, ctl.signal).then(setFound).catch(() => setFound([]));
    }, 200);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [name, customer, tenantId]);

  if (customer) {
    return (
      <div className="flex items-center justify-between gap-2 text-sm">
        <p><span className="text-stone-500">Cliente:</span> <strong>{customer.name}</strong></p>
        <button type="button" className="btn-danger px-2 py-1" aria-label="Trocar cliente" onClick={() => { onPick(null); onName(""); }}><X size={16} /></button>
      </div>
    );
  }
  return (
    <div className="relative">
      <label className="label" htmlFor="pdv-cliente">Cliente (opcional)</label>
      <input id="pdv-cliente" className="input" autoComplete="off" placeholder="Consumidor" value={name}
        onChange={(e) => onName(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} />
      {focus && name.trim().length >= 2 && found.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-md border border-stone-200 bg-white shadow-lg">
          {found.map((c) => (
            <li key={c.id}>
              <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-brand-50" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(c); setFocus(false); }}>
                {c.name} <span className="text-xs text-stone-500">{c.document ?? c.phone ?? ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
