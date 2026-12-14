import { test } from "node:test";
import assert from "node:assert/strict";
import {
  area,
  convert,
  describeInUnits,
  isValidQty,
  priceFor,
  quantityForMeasure,
  toBase,
  volume,
} from "./units.ts";

test("piso: 32 m² com 10% de perda em caixas de 2,16 m² dá 17 caixas", () => {
  const r = quantityForMeasure(32, { factor: 2.16, allowFraction: false }, 10);
  assert.equal(r.neededBase, 35.2);
  assert.equal(r.qty, 17);
  assert.equal(r.qtyBase, 36.72);
  assert.equal(r.leftoverBase, 1.52);
});

test("medida exata na embalagem não arredonda para cima por erro de ponto flutuante", () => {
  const r = quantityForMeasure(6.48, { factor: 2.16, allowFraction: false });
  assert.equal(r.qty, 3);
});

test("areia vendida em m³ aceita fração", () => {
  const v = volume(4, 3, 0.05); // contrapiso 4x3 com 5 cm
  assert.equal(v, 0.6);
  const r = quantityForMeasure(v, { factor: 1, allowFraction: true }, 5);
  assert.equal(r.qty, 0.63);
});

test("fio vendido em metro e em rolo de 100 m", () => {
  assert.equal(convert(2, 100, 1), 200); // 2 rolos = 200 m
  assert.equal(convert(250, 1, 100), 2.5);
  const r = quantityForMeasure(250, { factor: 100, allowFraction: false });
  assert.equal(r.qty, 3);
});

test("tijolo em milheiro", () => {
  assert.equal(toBase(2.5, 1000), 2500);
  assert.equal(priceFor(0.89, 1000), 890);
});

test("área e validação de quantidade", () => {
  assert.equal(area(5.2, 3.1), 16.12);
  assert.equal(isValidQty(3, false), true);
  assert.equal(isValidQty(2.5, false), false);
  assert.equal(isValidQty(2.5, true), true);
  assert.equal(isValidQty(0, true), false);
});

test("descrição do saldo na maior embalagem", () => {
  const units = [
    { unitId: "a", code: "M2", factor: 1, allowFraction: true },
    { unitId: "b", code: "CX", factor: 2.16, allowFraction: false },
  ];
  assert.equal(describeInUnits(194.4, "M2", units), "194,4 M2 (90 CX)");
  assert.equal(describeInUnits(10, "M2", units), "10 M2 (4 CX + 1,36 M2)");
  assert.equal(describeInUnits(1, "M2", units), "1 M2");
});

test("fator inválido é recusado", () => {
  assert.throws(() => toBase(1, 0));
  assert.throws(() => quantityForMeasure(-1, { factor: 1, allowFraction: true }));
});
