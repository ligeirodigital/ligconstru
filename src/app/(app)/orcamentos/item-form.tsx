"use client";

import { useActionState, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { area, formatMoney, formatQty, priceFor, quantityForMeasure, volume } from "@/lib/units";
import { parseDecimal } from "@/lib/format";
import { addItem, type State } from "./actions";

export interface ItemProduct {
  id: string;
  label: string;
  baseCode: string;
  baseKind: "contagem" | "linear" | "area" | "volume" | "massa";
  price: number;
  lossPct: number;
  units: { id: string; code: string; factor: number; allowFraction: boolean }[];
}

export function ItemForm({ quoteId, products }: { quoteId: string; products: ItemProduct[] }) {
  const [state, action, pending] = useActionState<State, FormData>(addItem, {});
  const [pid, setPid] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const p = products.find((x) => x.id === pid);
  const [unitId, setUnitId] = useState("");
  const unit = p?.units.find((u) => u.id === unitId) ?? p?.units.at(-1);

  const [mode, setMode] = useState<"qtd" | "medida">("qtd");
  const [qty, setQty] = useState("");
  const [dims, setDims] = useState({ c: "", l: "", e: "", direct: "" });
  const [loss, setLoss] = useState("");
  const [price, setPrice] = useState("");

  const filtered = useMemo(() => {
    const terms = search.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/\s+/).filter(Boolean);
    const norm = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return products.filter((x) => terms.every((t) => norm(x.label).includes(t))).slice(0, 30);
  }, [search, products]);

  const measure = useMemo(() => {
    if (!p) return 0;
    const c = parseDecimal(dims.c), l = parseDecimal(dims.l), e = parseDecimal(dims.e);
    if (p.baseKind === "area" && c > 0 && l > 0) return area(c, l);
    if (p.baseKind === "volume" && c > 0 && l > 0 && e > 0) return volume(c, l, e);
    return parseDecimal(dims.direct) || 0;
  }, [p, dims]);

  const calc = useMemo(() => {
    if (mode !== "medida" || !unit || !(measure > 0)) return null;
    try {
      return quantityForMeasure(measure, unit, parseDecimal(loss) || 0);
    } catch {
      return null;
    }
  }, [mode, unit, measure, loss]);

  const finalQty = mode === "medida" ? calc?.qty ?? 0 : parseDecimal(qty) || 0;
  const suggestedPrice = p && unit ? priceFor(p.price, unit.factor) : 0;
  const unitPrice = price === "" ? suggestedPrice : parseDecimal(price) || 0;
  const measureNote = calc && p
    ? `${formatQty(measure)} ${p.baseCode}${parseDecimal(loss) ? ` + ${formatQty(parseDecimal(loss))}% de perda` : ""}`
    : "";

  const pick = (id: string) => {
    const np = products.find((x) => x.id === id);
    setPid(id);
    setUnitId(np?.units.at(-1)?.id ?? "");
    setLoss(np ? String(np.lossPct).replace(".", ",") : "");
    setPrice("");
    setMode(np && np.baseKind !== "contagem" ? "medida" : "qtd");
    setOpen(false);
    setSearch("");
  };

  return (
    <form action={action} className="card space-y-4">
      <input type="hidden" name="quote_id" value={quoteId} />
      <input type="hidden" name="product_id" value={pid} />
      <input type="hidden" name="unit_id" value={unit?.id ?? ""} />
      <input type="hidden" name="qty" value={String(finalQty)} />
      <input type="hidden" name="unit_price" value={String(unitPrice)} />
      <input type="hidden" name="measure_note" value={measureNote} />
      <h2 className="font-semibold">Adicionar item</h2>

      <div className="relative">
        <label className="label" htmlFor="busca-produto">Produto</label>
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input id="busca-produto" className="input pl-9" value={p && !open ? p.label : search} autoComplete="off"
            placeholder="Digite o nome ou o código do produto"
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onChange={(e) => { setSearch(e.target.value); setOpen(true); }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && open && filtered[0]) { e.preventDefault(); pick(filtered[0].id); }
              if (e.key === "Escape") setOpen(false);
            }} />
        </div>
        {open && (
          <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-md border border-stone-200 bg-white shadow-lg">
            {filtered.map((x) => (
              <li key={x.id}>
                <button type="button" className="flex w-full justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-brand-50"
                  onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x.id)}>
                  <span>{x.label}</span>
                  <span className="whitespace-nowrap text-stone-500">{formatMoney(x.price)}/{x.baseCode}</span>
                </button>
              </li>
            ))}
            {!filtered.length && <li className="px-3 py-2 text-sm text-stone-500">Nenhum produto encontrado.</li>}
          </ul>
        )}
      </div>

      {p && unit && (
        <>
          <div className="flex gap-2">
            <button type="button" className={mode === "qtd" ? "btn-primary" : "btn-secondary"} onClick={() => setMode("qtd")}>Por quantidade</button>
            {p.baseKind !== "contagem" && (
              <button type="button" className={mode === "medida" ? "btn-primary" : "btn-secondary"} onClick={() => setMode("medida")}>Por medida da obra</button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-6">
            <div>
              <label className="label">Vender em</label>
              <select className="input" value={unit.id} onChange={(e) => { setUnitId(e.target.value); setPrice(""); }}>
                {p.units.map((u) => (
                  <option key={u.id} value={u.id}>{u.code}{u.factor !== 1 ? ` (${formatQty(u.factor)} ${p.baseCode})` : ""}</option>
                ))}
              </select>
            </div>

            {mode === "qtd" ? (
              <div>
                <label className="label">Quantidade ({unit.code})</label>
                <input className="input" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} required />
              </div>
            ) : p.baseKind === "area" ? (
              <>
                <div><label className="label">Comprimento (m)</label><input className="input" inputMode="decimal" value={dims.c} onChange={(e) => setDims({ ...dims, c: e.target.value })} /></div>
                <div><label className="label">Largura (m)</label><input className="input" inputMode="decimal" value={dims.l} onChange={(e) => setDims({ ...dims, l: e.target.value })} /></div>
                <div><label className="label">ou área (m²)</label><input className="input" inputMode="decimal" value={dims.direct} onChange={(e) => setDims({ ...dims, direct: e.target.value, c: "", l: "" })} /></div>
              </>
            ) : p.baseKind === "volume" ? (
              <>
                <div><label className="label">Compr. (m)</label><input className="input" inputMode="decimal" value={dims.c} onChange={(e) => setDims({ ...dims, c: e.target.value })} /></div>
                <div><label className="label">Largura (m)</label><input className="input" inputMode="decimal" value={dims.l} onChange={(e) => setDims({ ...dims, l: e.target.value })} /></div>
                <div><label className="label">Espessura (m)</label><input className="input" inputMode="decimal" value={dims.e} onChange={(e) => setDims({ ...dims, e: e.target.value })} placeholder="0,05" /></div>
              </>
            ) : (
              <div><label className="label">Medida ({p.baseCode})</label><input className="input" inputMode="decimal" value={dims.direct} onChange={(e) => setDims({ ...dims, direct: e.target.value })} /></div>
            )}

            {mode === "medida" && (
              <div><label className="label">Perda (%)</label><input className="input" inputMode="decimal" value={loss} onChange={(e) => setLoss(e.target.value)} /></div>
            )}
            <div>
              <label className="label">Preço por {unit.code}</label>
              <input className="input" inputMode="decimal" value={price === "" ? String(suggestedPrice).replace(".", ",") : price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div>
              <label className="label">Desconto (%)</label>
              <input className="input" name="discount_pct" inputMode="decimal" defaultValue="0" />
            </div>
          </div>

          {mode === "medida" && calc && (
            <p className="rounded-md bg-brand-50 p-3 text-sm text-brand-700">
              {formatQty(measure)} {p.baseCode}{parseDecimal(loss) ? ` + ${formatQty(parseDecimal(loss))}% de perda = ${formatQty(calc.neededBase)} ${p.baseCode}` : ""}
              {" → "}<strong>{formatQty(calc.qty)} {unit.code}</strong> ({formatQty(calc.qtyBase)} {p.baseCode}
              {calc.leftoverBase > 0 ? `, sobra de ${formatQty(calc.leftoverBase)} ${p.baseCode}` : ""})
            </p>
          )}

          <div className="flex items-center gap-3">
            <button className="btn-primary" disabled={pending || !(finalQty > 0)}>
              Adicionar {finalQty > 0 ? `${formatQty(finalQty)} ${unit.code} · ${formatMoney(finalQty * unitPrice)}` : ""}
            </button>
            {state.error && <p className="text-sm text-red-700">{state.error}</p>}
            {state.ok && <p className="text-sm text-green-700">{state.ok}</p>}
          </div>
        </>
      )}
    </form>
  );
}
