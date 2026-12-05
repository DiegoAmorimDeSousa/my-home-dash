import { test } from "node:test";
import assert from "node:assert/strict";
import { decodificarDoc } from "../telegram/firestore.js";

test("decodificar converte os tipos do Firestore REST", () => {
  const doc = { name: "projects/p/databases/(default)/documents/times/goias", fields: {
    nome: { stringValue: "Goiás" }, pontos: { integerValue: "138" }, ap: { doubleValue: 56.8 },
    ok: { booleanValue: true }, nada: { nullValue: null }, quando: { timestampValue: "2026-12-04T10:00:00Z" },
    lista: { arrayValue: { values: [{ stringValue: "a" }, { integerValue: "2" }] } },
    vazia: { arrayValue: {} },
    log: { mapValue: { fields: { "2026-12-04": { mapValue: { fields: { Dois: { mapValue: { fields: { t1: { mapValue: { fields: { por: { stringValue: "Diego" } } } } } } } } } } } } },
  } };
  assert.deepEqual(decodificarDoc(doc), {
    nome: "Goiás", pontos: 138, ap: 56.8, ok: true, nada: null, quando: "2026-12-04T10:00:00Z",
    lista: ["a", 2], vazia: [], log: { "2026-12-04": { Dois: { t1: { por: "Diego" } } } },
  });
});
