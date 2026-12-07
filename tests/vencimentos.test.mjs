import { test } from "node:test";
import assert from "node:assert/strict";
import { vencendo, textoVencimento } from "../painel/vencimentos.js";

const lista = [{ nome: "Token do cron-job.org", vence: "2027-03-07" }];

test("vencendo: só aparece dentro da antecedência, e continua depois de vencido", () => {
  assert.deepEqual(vencendo(lista, "2027-02-04", 30), []);
  assert.deepEqual(vencendo(lista, "2027-02-05", 30).map((v) => v.dias), [30]);
  assert.deepEqual(vencendo(lista, "2027-03-07", 30).map((v) => v.dias), [0]);
  assert.deepEqual(vencendo(lista, "2027-03-10", 30).map((v) => v.dias), [-3]);
  assert.deepEqual(vencendo(lista, "2027-02-20", 14), []);
});

test("textoVencimento: faltam, vence hoje e venceu", () => {
  assert.equal(textoVencimento({ nome: "X", dias: 1 }), "X vence amanhã");
  assert.equal(textoVencimento({ nome: "X", dias: 12 }), "X vence em 12 dias");
  assert.equal(textoVencimento({ nome: "X", dias: 0 }), "X vence hoje");
  assert.equal(textoVencimento({ nome: "X", dias: -1 }), "X venceu há 1 dia");
  assert.equal(textoVencimento({ nome: "X", dias: -5 }), "X venceu há 5 dias");
});
