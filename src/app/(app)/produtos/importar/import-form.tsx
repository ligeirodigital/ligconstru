"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { CSV_TEMPLATE } from "@/lib/import";
import type { Location } from "@/lib/types";
import { importProducts, type ImportState } from "./actions";

export function ImportForm({ locations }: { locations: Location[] }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importProducts, {});
  const [csv, setCsv] = useState("");

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    const buf = await f.arrayBuffer();
    // Excel costuma salvar CSV em Windows-1252; tenta UTF-8 e cai para latin1 se houver caracteres inválidos.
    let text = new TextDecoder("utf-8").decode(buf);
    if (text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(buf);
    setCsv(text);
  };

  const downloadTemplate = () => {
    const blob = new Blob(["\uFEFF" + CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "modelo-produtos-ligconstru.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const lines = csv.split(/\r?\n/).filter((l) => l.trim()).length;
  const done = state.created !== undefined;

  return (
    <div className="space-y-4">
      <section className="card space-y-3 text-sm">
        <h2 className="font-semibold">Como preparar a planilha</h2>
        <p>Salve a planilha como CSV. A primeira linha deve ter os nomes das colunas. Obrigatórias: <strong>codigo</strong>, <strong>descricao</strong> e <strong>unidade</strong> (UN, M, M2, M3, CX, SC, KG, BR, RL, MIL...).</p>
        <p>Opcionais: preco, custo, ncm, ean, marca, perda (%), <strong>embalagem</strong> e <strong>fator</strong> (ex.: piso em M2 vendido em CX de 2,16 m²) e estoque (na unidade base).</p>
        <button type="button" className="btn-secondary" onClick={downloadTemplate}>Baixar planilha modelo</button>
      </section>

      <form action={action} className="card space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <label className="btn-secondary cursor-pointer">
            <Upload size={16} /> Escolher arquivo CSV
            <input type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <span className="text-sm text-stone-600">{lines ? `${lines - 1} linha(s) de produto` : "ou cole o conteúdo abaixo"}</span>
        </div>
        <textarea className="input font-mono text-xs" name="csv" rows={10} value={csv} onChange={(e) => setCsv(e.target.value)}
          placeholder="codigo;descricao;unidade;preco" />
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <label className="label">Lançar a coluna estoque em</label>
            <select className="input" name="location_id" defaultValue={locations[0]?.id}>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              <option value="">Não lançar estoque</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm md:mt-6">
            <input type="checkbox" name="update" value="1" /> Atualizar produtos que já existem (pelo código)
          </label>
        </div>
        <button className="btn-primary" disabled={pending || !csv.trim()}>{pending ? "Importando..." : "Importar produtos"}</button>
        {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      </form>

      {done && (
        <section className="card space-y-2 text-sm">
          <p className="font-semibold">
            {state.created} criado(s), {state.updated} atualizado(s){state.skipped ? `, ${state.skipped} já existiam e foram mantidos` : ""}.
          </p>
          {!!state.errors?.length && (
            <>
              <p className="text-red-700">{state.errors.length} linha(s) não importada(s):</p>
              <ul className="max-h-64 list-inside list-disc overflow-auto text-red-700">
                {state.errors.map((e, i) => <li key={i}>{e.line ? `Linha ${e.line}: ` : ""}{e.message}</li>)}
              </ul>
            </>
          )}
          <Link href="/produtos" className="btn-secondary">Ver produtos</Link>
        </section>
      )}
    </div>
  );
}
