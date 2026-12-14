"use client";

import { useActionState, useMemo, useState } from "react";
import type { Product, Unit } from "@/lib/types";
import { formatMoney, priceFor, quantityForMeasure } from "@/lib/units";
import { parseDecimal } from "@/lib/format";
import { saveProduct, type FormState } from "./actions";

interface Row { key: number; unit_id: string; factor: string; allow_fraction: boolean }

const KIND_HINT: Record<Unit["kind"], string> = {
  contagem: "unidade",
  linear: "metro",
  area: "m²",
  volume: "m³",
  massa: "kg",
};

export function ProductForm({ product, units, canEdit }: { product?: Product; units: Unit[]; canEdit: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProduct, {});
  const [baseUnitId, setBaseUnitId] = useState(product?.base_unit_id ?? units.find((u) => u.code === "UN")?.id ?? "");
  const [price, setPrice] = useState(String(product?.sale_price ?? ""));
  const [lossPct, setLossPct] = useState(String(product?.loss_pct ?? "0"));
  const baseUnit = units.find((u) => u.id === baseUnitId);
  const baseRow = product?.product_units?.find((pu) => pu.unit_id === baseUnitId);

  const [rows, setRows] = useState<Row[]>(() =>
    (product?.product_units ?? [])
      .filter((pu) => pu.unit_id !== product?.base_unit_id)
      .map((pu, i) => ({ key: i, unit_id: pu.unit_id, factor: String(pu.factor).replace(".", ","), allow_fraction: pu.allow_fraction })),
  );
  const [baseFraction, setBaseFraction] = useState(baseRow?.allow_fraction ?? (baseUnit ? baseUnit.kind !== "contagem" : false));

  const example = useMemo(() => {
    const r = rows.find((r) => parseDecimal(r.factor) > 0 && !r.allow_fraction);
    if (!r || !baseUnit || baseUnit.kind === "contagem") return null;
    const u = units.find((x) => x.id === r.unit_id);
    const measure = 30;
    const res = quantityForMeasure(measure, { factor: parseDecimal(r.factor), allowFraction: false }, parseDecimal(lossPct) || 0);
    return `Ex.: ${measure} ${baseUnit.code} com ${parseDecimal(lossPct) || 0}% de perda = ${res.qty} ${u?.code} (${res.qtyBase.toLocaleString("pt-BR")} ${baseUnit.code}).`;
  }, [rows, baseUnit, units, lossPct]);

  const addRow = () => setRows((r) => [...r, { key: Date.now(), unit_id: "", factor: "", allow_fraction: false }]);
  const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <form action={action} className="space-y-6">
      {product && <input type="hidden" name="id" value={product.id} />}
      <fieldset disabled={!canEdit} className="space-y-6">
        <section className="card grid grid-cols-1 gap-4 md:grid-cols-6">
          <div className="md:col-span-2">
            <label className="label" htmlFor="sku">Código</label>
            <input className="input" id="sku" name="sku" required defaultValue={product?.sku} />
          </div>
          <div className="md:col-span-4">
            <label className="label" htmlFor="name">Descrição</label>
            <input className="input" id="name" name="name" required defaultValue={product?.name} placeholder="Ex.: Porcelanato 60x60 acetinado" />
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="ean">Código de barras (EAN)</label>
            <input className="input" id="ean" name="ean" inputMode="numeric" defaultValue={product?.ean ?? ""} />
          </div>
          <div className="md:col-span-2">
            <label className="label" htmlFor="brand">Marca</label>
            <input className="input" id="brand" name="brand" defaultValue={product?.brand ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="ncm">NCM</label>
            <input className="input" id="ncm" name="ncm" inputMode="numeric" maxLength={10} defaultValue={product?.ncm ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="cest">CEST</label>
            <input className="input" id="cest" name="cest" inputMode="numeric" maxLength={9} defaultValue={product?.cest ?? ""} />
          </div>
        </section>

        <section className="card space-y-4">
          <div>
            <h2 className="font-semibold">Unidades e conversão</h2>
            <p className="text-sm text-stone-600">
              O estoque e o preço ficam na unidade base. Cadastre as embalagens em que o produto é vendido
              (caixa, saco, barra, rolo, milheiro) dizendo quanto cada uma vale na unidade base.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div>
              <label className="label" htmlFor="base_unit_id">Unidade base</label>
              <select className="input" id="base_unit_id" name="base_unit_id" value={baseUnitId} disabled={!!product}
                onChange={(e) => {
                  setBaseUnitId(e.target.value);
                  setBaseFraction(units.find((u) => u.id === e.target.value)?.kind !== "contagem");
                }}>
                {units.map((u) => <option key={u.id} value={u.id}>{u.code} · {u.name}</option>)}
              </select>
              {product && <p className="mt-1 text-xs text-stone-500">A unidade base não muda depois de criada.</p>}
            </div>
            <div>
              <label className="label" htmlFor="sale_price">Preço por {baseUnit?.code ?? "unidade"}</label>
              <input className="input" id="sale_price" name="sale_price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="cost_price">Custo por {baseUnit?.code ?? "unidade"}</label>
              <input className="input" id="cost_price" name="cost_price" inputMode="decimal" defaultValue={product?.cost_price ?? ""} />
            </div>
            <div>
              <label className="label" htmlFor="loss_pct">Perda sugerida (%)</label>
              <input className="input" id="loss_pct" name="loss_pct" inputMode="decimal" value={lossPct} onChange={(e) => setLossPct(e.target.value)} />
            </div>
          </div>

          <table className="table">
            <thead>
              <tr><th>Unidade de venda</th><th>Equivale a</th><th>Vende fracionado?</th><th>Preço na unidade</th><th /></tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <input type="hidden" name="pu_unit" value={baseUnitId} />
                  <input type="hidden" name="pu_factor" value="1" />
                  <span className="font-medium">{baseUnit?.code}</span> <span className="badge">base</span>
                </td>
                <td>1 {baseUnit?.code}</td>
                <td>
                  <input type="hidden" name="pu_fraction" value={baseFraction ? "1" : "0"} />
                  <input type="checkbox" checked={baseFraction} onChange={(e) => setBaseFraction(e.target.checked)} aria-label="Base vende fracionado" />
                </td>
                <td>{formatMoney(parseDecimal(price) || 0)}</td>
                <td />
              </tr>
              {rows.map((r) => {
                const f = parseDecimal(r.factor);
                return (
                  <tr key={r.key}>
                    <td>
                      <select className="input" name="pu_unit" value={r.unit_id} onChange={(e) => update(r.key, { unit_id: e.target.value })} aria-label="Unidade">
                        <option value="">Escolha...</option>
                        {units.filter((u) => u.id !== baseUnitId).map((u) => <option key={u.id} value={u.id}>{u.code} · {u.name}</option>)}
                      </select>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <input className="input w-28" name="pu_factor" inputMode="decimal" value={r.factor} placeholder="0,00"
                          onChange={(e) => update(r.key, { factor: e.target.value })} aria-label="Fator" />
                        <span className="text-stone-600">{baseUnit?.code ?? KIND_HINT.contagem}</span>
                      </div>
                    </td>
                    <td>
                      <input type="hidden" name="pu_fraction" value={r.allow_fraction ? "1" : "0"} />
                      <input type="checkbox" checked={r.allow_fraction} onChange={(e) => update(r.key, { allow_fraction: e.target.checked })} aria-label="Vende fracionado" />
                    </td>
                    <td>{f > 0 ? formatMoney(priceFor(parseDecimal(price) || 0, f)) : "—"}</td>
                    <td><button type="button" className="btn-danger" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>Remover</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn-secondary" onClick={addRow}>+ Adicionar embalagem</button>
            {example && <p className="text-sm text-stone-600">{example}</p>}
          </div>
        </section>

        <section className="card grid grid-cols-1 gap-4 md:grid-cols-4">
          <div>
            <label className="label" htmlFor="min_stock">Estoque mínimo ({baseUnit?.code})</label>
            <input className="input" id="min_stock" name="min_stock" inputMode="decimal" defaultValue={product?.min_stock ?? ""} />
          </div>
          <div>
            <label className="label" htmlFor="active">Situação</label>
            <select className="input" id="active" name="active" defaultValue={product?.active === false ? "0" : "1"}>
              <option value="1">Ativo</option>
              <option value="0">Inativo</option>
            </select>
          </div>
        </section>
      </fieldset>

      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {canEdit && <button className="btn-primary" disabled={pending}>{pending ? "Salvando..." : "Salvar produto"}</button>}
    </form>
  );
}
