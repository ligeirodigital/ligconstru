import { test } from "node:test";
import assert from "node:assert/strict";
import { CSV_TEMPLATE, parseNumber, parseProductsCsv, splitLine } from "./import.ts";

const UNITS = new Set(["UN", "CX", "SC", "M", "M2", "M3", "RL", "KG"]);

test("modelo de planilha importa as 4 linhas", () => {
  const r = parseProductsCsv(CSV_TEMPLATE, UNITS);
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows.length, 4);
  const piso = r.rows[0];
  assert.equal(piso.unit, "M2");
  assert.equal(piso.price, 59.9);
  assert.equal(piso.packUnit, "CX");
  assert.equal(piso.packFactor, 2.16);
  assert.equal(piso.lossPct, 10);
  assert.equal(piso.stock, 216);
  assert.equal(r.rows[1].packUnit, null);
});

test("cabeçalho com acento e vírgula como separador", () => {
  const r = parseProductsCsv('Código,Descrição,Unidade,Preço\nA1,"Tijolo, 8 furos",UN,0.89', UNITS);
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows[0].name, "Tijolo, 8 furos");
  assert.equal(r.rows[0].price, 0.89);
});

test("m² e m³ escritos com símbolo viram M2 e M3", () => {
  const r = parseProductsCsv("codigo;descricao;unidade\nP;Piso;m²\nB;Brita;m³", UNITS);
  assert.deepEqual(r.rows.map((x) => x.unit), ["M2", "M3"]);
});

test("linhas com problema são listadas com o número da linha", () => {
  const csv = "codigo;descricao;unidade;preco;embalagem;fator\nX;;UN;1\nY;Y;ZZ;1\nZ;Z;M2;abc\nW;W;M2;1;CX;\nX2;ok;UN;1\nX2;dup;UN;1";
  const r = parseProductsCsv(csv, UNITS);
  assert.equal(r.rows.length, 1);
  assert.deepEqual(r.errors.map((e) => e.line), [2, 3, 4, 5, 7]);
  assert.match(r.errors[0].message, /descrição vazia/);
  assert.match(r.errors[1].message, /unidade "ZZ"/);
  assert.match(r.errors[3].message, /fator da embalagem/);
  assert.match(r.errors[4].message, /repetido/);
});

test("cabeçalho sem colunas obrigatórias", () => {
  const r = parseProductsCsv("nome;preco\na;1", UNITS);
  assert.equal(r.rows.length, 0);
  assert.match(r.errors[0].message, /codigo, descricao e unidade/);
});

test("números e aspas", () => {
  assert.equal(parseNumber("R$ 1.234,56"), 1234.56);
  assert.equal(parseNumber("1234.5"), 1234.5);
  assert.deepEqual(splitLine('a;"b ""c"";d";e', ";"), ["a", 'b "c";d', "e"]);
});
