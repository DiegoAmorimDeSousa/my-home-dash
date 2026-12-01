import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chaveComodo, agruparPorComodo, pontuacaoComodos, sugerirGastos, somaGastos,
  sobraDoMes, comprasPossiveis, prioridadesCasa,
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

const orc = (dS, bS, contas, extras = []) => ({
  salarios: { Diego: { salario: dS, extras }, Beatriz: { salario: bS, extras: [] } },
  contas: contas.map((valor, i) => ({ id: `c${i}`, valor })),
});

test("sobraDoMes = salários dos dois menos todas as contas, sem extras", () => {
  assert.equal(sobraDoMes(orc(6000, 2000, [1500, 300.5], [{ nome: "VA", valor: 700 }])), 6199.5);
  assert.equal(sobraDoMes(null), null);
  assert.equal(sobraDoMes(orc(1000, 0, [1500])), -500);
});

test("comprasPossiveis separa cabe, faltam e sem valor", () => {
  const a = item({ titulo: "a", valorEstimado: 300, urgencia: "logo" });
  const b = item({ titulo: "b", valorEstimado: 900, urgencia: "urgente" });
  const c = item({ titulo: "c", valorEstimado: 1500 });
  const d = item({ titulo: "d", valorEstimado: 0 });
  const e = item({ titulo: "e", valorEstimado: "" });
  const f = item({ titulo: "f" });
  const feito = item({ titulo: "feito", valorEstimado: 10, feito: true });
  const sub = item({ titulo: "sub", valorEstimado: 10, paiId: a.id });
  const r = comprasPossiveis([a, b, c, d, e, f, feito, sub], 1000);
  assert.deepEqual(r.cabem.map((i) => i.titulo), ["b", "a"]);
  assert.deepEqual(r.faltam.map(({ item: i, falta }) => [i.titulo, falta]), [["c", 500]]);
  assert.deepEqual(r.semValor.map((i) => i.titulo).sort(), ["d", "e", "f"]);
});

test("comprasPossiveis com sobra negativa e sem orçamento", () => {
  const a = item({ valorEstimado: 50 });
  assert.deepEqual(comprasPossiveis([a], -100).faltam.map((x) => x.falta), [150]);
  const semOrc = comprasPossiveis([a, item()], null);
  assert.equal(semOrc.cabem.length + semOrc.faltam.length, 0);
  assert.equal(semOrc.semValor.length, 2);
});

test("prioridadesCasa ordena por urgência e criação, ignora feitos e subitens", () => {
  const x = item({ titulo: "x", urgencia: "quando_der" });
  const y = item({ titulo: "y" });
  const z = item({ titulo: "z", urgencia: "urgente" });
  const w = item({ titulo: "w", urgencia: "logo" });
  const feito = item({ titulo: "feito", urgencia: "urgente", feito: true });
  const sub = item({ titulo: "sub", urgencia: "urgente", paiId: x.id });
  assert.deepEqual(prioridadesCasa([x, y, z, w, feito, sub], 3).map((i) => i.titulo), ["z", "w", "y"]);
});
