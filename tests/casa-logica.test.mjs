import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chaveComodo, agruparPorComodo, pontuacaoComodos, sugerirGastos, somaGastos,
} from "../painel/casa/logica.js";

let seq = 0;
const item = (campos = {}) => ({
  id: `i${++seq}`, listaId: "L", paiId: null, titulo: `Item ${seq}`, descricao: "",
  comodo: "", urgencia: null, feito: false, feitoEm: null, gastos: [],
  criadoEm: new Date(2026, 0, 1, 0, 0, seq), ...campos,
});
const diasAtras = (n, base = new Date(2026, 11, 1, 12)) => new Date(base.getTime() - n * 86400000);

test("chaveComodo ignora caixa, acento e espaços", () => {
  assert.equal(chaveComodo("  Cozínha "), "cozinha");
  assert.equal(chaveComodo(""), "");
  assert.equal(chaveComodo(undefined), "");
});

test("agrupa por cômodo ignorando caixa e acento", () => {
  const itens = [item({ comodo: "cozinha" }), item({ comodo: "Cozinha " }), item({ comodo: "Cozínha" })];
  const { abertos } = agruparPorComodo(itens);
  assert.equal(abertos.length, 1);
  assert.equal(abertos[0].comodo, "cozinha");
  assert.equal(abertos[0].itens.length, 3);
});

test("ordena itens dentro do grupo por urgência", () => {
  const itens = [
    item({ comodo: "Sala", titulo: "a", urgencia: "quando_der" }),
    item({ comodo: "Sala", titulo: "b", urgencia: null }),
    item({ comodo: "Sala", titulo: "c", urgencia: "urgente" }),
    item({ comodo: "Sala", titulo: "d", urgencia: "logo" }),
  ];
  const { abertos } = agruparPorComodo(itens);
  assert.deepEqual(abertos[0].itens.map((i) => i.titulo), ["c", "d", "b", "a"]);
});

test("grupo sem cômodo vai por último e é o único quando ninguém tem cômodo", () => {
  const comMistura = agruparPorComodo([item({ comodo: "" }), item({ comodo: "Garagem" })]);
  assert.deepEqual(comMistura.abertos.map((g) => g.comodo), ["Garagem", null]);

  const semComodo = agruparPorComodo([item(), item()]);
  assert.equal(semComodo.abertos.length, 1);
  assert.equal(semComodo.abertos[0].comodo, null);
  assert.equal(semComodo.abertos[0].itens.length, 2);

  assert.deepEqual(agruparPorComodo([]).abertos, []);
});

test("grupos em ordem de atenção", () => {
  const itens = [
    item({ comodo: "Sala", urgencia: "quando_der" }),
    item({ comodo: "Garagem", urgencia: "urgente" }),
  ];
  assert.deepEqual(agruparPorComodo(itens).abertos.map((g) => g.comodo), ["Garagem", "Sala"]);
});

test("feitos saem dos grupos, mais recentes primeiro", () => {
  const antigo = item({ comodo: "Sala", feito: true, feitoEm: diasAtras(5), titulo: "antigo" });
  const recente = item({ comodo: "Sala", feito: true, feitoEm: diasAtras(1), titulo: "recente" });
  const aberto = item({ comodo: "Sala" });
  const { abertos, feitos } = agruparPorComodo([antigo, aberto, recente]);
  assert.deepEqual(abertos[0].itens.map((i) => i.id), [aberto.id]);
  assert.deepEqual(feitos.map((i) => i.titulo), ["recente", "antigo"]);
});

test("pontuação por cômodo", () => {
  const pai = item({ comodo: "Garagem", urgencia: "urgente" });
  const itens = [
    pai,
    item({ comodo: "garagem", urgencia: "logo" }),
    item({ comodo: "Sala", urgencia: "quando_der" }),
    item({ comodo: "Sala", urgencia: "urgente", feito: true }),
    item({ comodo: "Sala", urgencia: "urgente", paiId: pai.id }),
    item({ comodo: "" }),
  ];
  assert.deepEqual(pontuacaoComodos(itens), [
    { comodo: "Garagem", pontos: 5, abertos: 2, urgente: true },
    { comodo: "Sala", pontos: 1, abertos: 1, urgente: false },
  ]);
});

test("sugerirGastos prioriza palavras em comum e corta 60 dias", () => {
  const hoje = new Date(2026, 11, 1, 12);
  const tx = [
    { id: "a", descricao: "Telhas Silva", data: diasAtras(1, hoje), valor: 10 },
    { id: "b", descricao: "telha colonial", data: diasAtras(10, hoje), valor: 20 },
    { id: "c", descricao: "Telha velha", data: diasAtras(70, hoje), valor: 30 },
    { id: "d", descricao: "Mercado", data: diasAtras(2, hoje), valor: 40 },
  ];
  assert.deepEqual(sugerirGastos("Comprar telha", tx, hoje).map((t) => t.id), ["b", "a", "d"]);
});

test("sugerirGastos aceita Timestamp do Firestore", () => {
  const hoje = new Date(2026, 11, 1, 12);
  const ts = (d) => ({ toMillis: () => d.getTime() });
  const tx = [{ id: "a", descricao: "Madeira", data: ts(diasAtras(3, hoje)), valor: 5 }];
  assert.deepEqual(sugerirGastos("comprar madeira", tx, hoje).map((t) => t.id), ["a"]);
});

test("somaGastos ignora id apagado", () => {
  assert.equal(somaGastos(["a", "x"], new Map([["a", 10.5]])), 10.5);
  assert.equal(somaGastos(undefined, new Map()), 0);
});
