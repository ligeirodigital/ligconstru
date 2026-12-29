import { test } from "node:test";
import assert from "node:assert/strict";
import { lineTotal, money, settle, unitPrice } from "./pdv.ts";
import { crc16, normalizePixKey, pixPayload } from "./pix.ts";

test("arredonda como o Postgres", () => {
  assert.equal(money(1.005), 1.01);
  assert.equal(money(0.1 + 0.2), 0.3);
  assert.equal(unitPrice(59.9, 2.16), 129.38);
  assert.equal(lineTotal(1, 100, 10), 90);
  assert.equal(lineTotal(3, 0.335), 1.01);
});

test("dinheiro com troco", () => {
  const s = settle(37.5, [{ method: "dinheiro", value: 50 }]);
  assert.deepEqual(s, { payments: [{ method: "dinheiro", amount: 37.5, received: 50, installments: 1 }], missing: 0, excess: 0, change: 12.5 });
});

test("linha em branco leva o resto", () => {
  const s = settle(100, [{ method: "pix", value: null }, { method: "credito", value: 60, installments: 3 }]);
  assert.deepEqual(s.payments.map((p) => [p.method, p.amount, p.installments]), [["pix", 40, 1], ["credito", 60, 3]]);
  assert.equal(s.missing, 0);
});

test("falta e excesso", () => {
  assert.equal(settle(100, [{ method: "dinheiro", value: 30 }]).missing, 70);
  assert.equal(settle(100, []).missing, 100);
  const s = settle(100, [{ method: "debito", value: 120 }]);
  assert.equal(s.excess, 20);
  assert.equal(s.change, 0);
});

test("dinheiro só cobre o que o cartão não pagou", () => {
  const s = settle(100, [{ method: "dinheiro", value: 50 }, { method: "debito", value: 70 }]);
  assert.equal(s.payments[0].amount, 30);
  assert.equal(s.change, 20);
});

test("CRC16 de referência", () => assert.equal(crc16("123456789"), "29B1"));

test("Pix copia e cola", () => {
  // Exemplo do manual do BR Code do Banco Central, com CRC conhecido.
  const manual = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
  assert.equal(crc16(manual), "1D3D");
  const p = pixPayload({ key: "a@b.com", name: "Construção & Cia do João Materiais Ltda", city: "São Paulo", amount: 12.5 });
  assert.ok(p.includes("540512.50"));
  assert.ok(p.includes("5925Construcao Cia do Joao Ma"));
  assert.ok(p.includes("6009Sao Paulo"));
  assert.equal(p.slice(-4), crc16(p.slice(0, -4)));
});

test("chaves Pix", () => {
  assert.equal(normalizePixKey("Loja@Exemplo.com"), "loja@exemplo.com");
  assert.equal(normalizePixKey("11.222.333/0001-81"), "11222333000181");
  assert.equal(normalizePixKey("529.982.247-25"), "52998224725");
  assert.equal(normalizePixKey("(11) 98765-4321"), "+5511987654321");
  assert.equal(normalizePixKey("+55 11 98765-4321"), "+5511987654321");
  assert.equal(normalizePixKey("abc"), null);
  assert.equal(normalizePixKey("123"), null);
});
