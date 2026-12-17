import { test } from "node:test";
import assert from "node:assert/strict";
import {
  contaComoGasto, grupoDe, resumoMes, comparacao, ranking, mesesComDados, somarMes, gastoPorDia, maioresCompras,
} from "../painel/financas/logica.js";

const t = (dia, valor, categoria, extra = {}) => ({ data: new Date(dia + "T12:00"), valor, categoria, metodo: "debito", descricao: "", ...extra });

test("contaComoGasto exclui Fatura e Investimento sem caixa/acento", () => {
  assert.equal(contaComoGasto({ categoria: "Fatura" }), false);
  assert.equal(contaComoGasto({ categoria: "fatura" }), false);
  assert.equal(contaComoGasto({ categoria: "Investimento" }), false);
  assert.equal(contaComoGasto({ categoria: "Mercado" }), true);
  assert.equal(contaComoGasto({}), true);
});

test("grupoDe acha gasolina pela descrição em qualquer categoria", () => {
  assert.equal(grupoDe({ categoria: "Carro", descricao: "AutoPosto Topazio" }), "gasolina");
  assert.equal(grupoDe({ categoria: "Viagem", descricao: "Combustível" }), "gasolina");
  assert.equal(grupoDe({ categoria: "Contas", descricao: "Gasolina" }), "gasolina");
  assert.equal(grupoDe({ categoria: "Contas", descricao: "Celesc" }), "contas");
  assert.equal(grupoDe({ categoria: "Mercado", descricao: "Angeloni" }), "mercado");
  assert.equal(grupoDe({ categoria: "Lanche", descricao: "X" }), "lanche");
  assert.equal(grupoDe({ categoria: "Lazer", descricao: "Cinema" }), null);
});

test("resumoMes soma todos os métodos e separa o cartão da mãe", () => {
  const lista = [
    t("2026-11-02", 100, "Mercado"),
    t("2026-11-03", 200, "Gasolina", { metodo: "cartao_mae" }),
    t("2026-11-04", 30, "Lanche", { metodo: "credito" }),
    t("2026-11-05", 500, "Fatura"),
    t("2026-11-06", 1000, "Investimento"),
    t("2026-11-07", 150, "Contas", { metodo: "V.A" }),
    t("2026-10-07", 999, "Mercado"),
  ];
  assert.deepEqual(resumoMes(lista, "2026-11"), {
    total: 480, mae: 200, qtd: 4, grupos: { gasolina: 200, contas: 150, mercado: 100, lanche: 30 },
  });
});

test("resumoMes ignora data ausente e valor inválido", () => {
  const lista = [
    { valor: 50, categoria: "Mercado" },
    t("2026-11-02", "abc", "Mercado"),
    t("2026-11-02", "12.5", "Mercado"),
  ];
  const r = resumoMes(lista, "2026-11");
  assert.equal(r.total, 12.5);
  assert.equal(r.grupos.mercado, 12.5);
});

test("resumoMes aceita data com toDate()", () => {
  const lista = [{ data: { toDate: () => new Date("2026-11-03T12:00") }, valor: 10, categoria: "Mercado" }];
  assert.equal(resumoMes(lista, "2026-11").total, 10);
});

test("comparacao usa os 2 meses fechados e o atual", () => {
  const lista = [t("2026-09-05", 100, "Mercado"), t("2026-10-05", 200, "Mercado"), t("2026-11-05", 300, "Mercado"), t("2026-12-02", 50, "Mercado")];
  const c = comparacao(lista, new Date("2026-12-03T12:00"));
  assert.deepEqual(c.meses, ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(c.linhas.map((l) => l.id), ["total", "mercado", "gasolina", "lanche", "contas", "mae"]);
  const m = c.linhas.find((l) => l.id === "mercado");
  assert.deepEqual(m.valores, [200, 300, 50]);
  assert.equal(m.delta, 100);
  assert.equal(m.pct, 50);
  assert.equal(c.linhas[0].rotulo, "Total");
  assert.equal(c.linhas.find((l) => l.id === "contas").rotulo, "Contas da casa");
  assert.equal(c.linhas.find((l) => l.id === "mae").rotulo, "Cartão da mãe");
});

test("comparacao em janeiro volta ao ano anterior", () => {
  assert.deepEqual(comparacao([], new Date("2027-01-10T12:00")).meses, ["2026-11", "2026-12", "2027-01"]);
});

test("comparacao com mês base zerado dá pct null", () => {
  const c = comparacao([t("2026-11-05", 40, "Lanche")], new Date("2026-12-03T12:00"));
  const l = c.linhas.find((x) => x.id === "lanche");
  assert.equal(l.delta, 40);
  assert.equal(l.pct, null);
});

test("ranking ordena e calcula pct sem Fatura", () => {
  const lista = [t("2026-11-01", 300, "Mercado"), t("2026-11-02", 100, "Lanche"), t("2026-11-03", 900, "Fatura"), t("2026-11-04", 100, undefined)];
  assert.deepEqual(ranking(lista, "2026-11"), [
    { categoria: "Mercado", valor: 300, pct: 60 },
    { categoria: "Lanche", valor: 100, pct: 20 },
    { categoria: "Outros", valor: 100, pct: 20 },
  ]);
});

test("mesesComDados inclui o mês atual e ordena desc", () => {
  const lista = [t("2026-09-01", 1, "X"), t("2026-11-01", 1, "X"), t("2026-11-02", 1, "X")];
  assert.deepEqual(mesesComDados(lista, new Date("2026-12-03T12:00")), ["2026-12", "2026-11", "2026-09"]);
});

test("somarMes cruza o ano", () => {
  assert.equal(somarMes("2026-01", -1), "2025-12");
  assert.equal(somarMes("2026-12", 1), "2027-01");
});

// ── Partes portadas do módulo antigo ──
import { categoriasConhecidas, metodosConhecidos } from "../painel/financas/categorias.js";
import { lerLista } from "../painel/financas/colar.js";
import { calcularOrcamento, orcDocPlanilha } from "../painel/financas/calculo.js";

const opc = (hoje) => ({ hoje: new Date(hoje + "T12:00"), categorias: ["Gasolina", "Mercado", "Contas"], dono: "Diego" });

test("categoriasConhecidas junta fixas e as dos dados", () => {
  const c = categoriasConhecidas([{ categoria: "Gasolina" }, { categoria: "Mercado" }]);
  assert.ok(c.includes("Mercado") && c.includes("Gasolina"));
  assert.equal(c.filter((x) => x === "Mercado").length, 1);
});

test("metodosConhecidos traz os 3 fixos e os dos dados", () => {
  const m = metodosConhecidos([{ metodo: "V.A" }, { metodo: "Cartão Mãe" }]);
  ["debito", "credito", "cartao_mae", "V.A"].forEach((x) => assert.ok(m.includes(x), x));
  assert.ok(!m.includes("Cartão Mãe"));
});

test("lerLista lê data, valor, método e categoria", () => {
  assert.deepEqual(lerLista("22/11 - Gasolina - 200 - cartão da mãe", opc("2026-12-03")), [
    { data: "2026-11-22", descricao: "Gasolina", valor: 200, categoria: "Gasolina", metodo: "cartao_mae", dono: "Diego" },
  ]);
});

test("lerLista: data futura sem ano é do ano passado", () => {
  const [l] = lerLista("28/12 - Pão - 5,50 - bia", opc("2027-01-05"));
  assert.equal(l.data, "2026-12-28");
  assert.equal(l.valor, 5.5);
  assert.equal(l.dono, "Beatriz");
  assert.equal(l.metodo, "debito");
});

test("lerLista: valor com milhar", () => {
  const [l] = lerLista("01/12; Aluguel; 1.234,56; Contas", opc("2026-12-03"));
  assert.equal(l.valor, 1234.56);
  assert.equal(l.categoria, "Contas");
});

test("calcularOrcamento continua igual", () => {
  const r = calcularOrcamento(orcDocPlanilha("2026-11"));
  assert.equal(typeof r.total, "number");
  assert.equal(typeof r.sobra.Diego, "number");
  assert.equal(typeof r.sobra.Beatriz, "number");
});

// ── Movimentações ──
import { filtrar } from "../painel/financas/logica.js";

const movs = [
  t("2026-11-02", 10, "Mercado", { id: "a", dono: "Diego", descricao: "Angeloni" }),
  t("2026-11-03", 20, "Lanche", { id: "b", dono: "Beatriz", metodo: "Cartão Mãe", descricao: "Café da manhã" }),
  t("2026-10-03", 30, "Lanche", { id: "c", dono: "Diego", metodo: "cartao_mae", descricao: "Café da tarde" }),
  t("2026-11-04", 40, undefined, { id: "d", dono: "Diego", metodo: "credito", descricao: "Diversos" }),
];
const filtroBase = { mes: "2026-11", cat: "", metodo: "", dono: "", busca: "" };
const ids = (l) => l.map((x) => x.id);

test("filtrar por mês, categoria, método e quem", () => {
  assert.deepEqual(ids(filtrar(movs, filtroBase)), ["a", "b", "d"]);
  assert.deepEqual(ids(filtrar(movs, { ...filtroBase, cat: "Lanche" })), ["b"]);
  assert.deepEqual(ids(filtrar(movs, { ...filtroBase, cat: "Outros" })), ["d"]);
  assert.deepEqual(ids(filtrar(movs, { ...filtroBase, metodo: "cartao_mae" })), ["b"]);
  assert.deepEqual(ids(filtrar(movs, { ...filtroBase, dono: "Diego" })), ["a", "d"]);
});

test("filtrar com todos os meses e busca sem acento", () => {
  assert.deepEqual(ids(filtrar(movs, { ...filtroBase, mes: "todos", busca: "cafe" })), ["b", "c"]);
});

test("gastoPorDia soma por dia, ignora Fatura e para em hoje no mês atual", () => {
  const lista = [
    t("2026-12-01", 10.1, "Lanche"),
    t("2026-12-01", 5.2, "Mercado"),
    t("2026-12-03", 40, "Lazer"),
    t("2026-12-03", 999, "Fatura"),
    t("2026-12-20", 50, "Lanche"),
    t("2026-11-30", 7, "Lanche"),
  ];
  const r = gastoPorDia(lista, "2026-12", new Date("2026-12-05T10:00"));
  assert.equal(r.dias.length, 5);
  assert.deepEqual(r.dias.map((d) => d.valor), [15.3, 0, 40, 0, 0]);
  assert.equal(r.total, 55.3);
  assert.equal(r.media, 11.06);
  assert.deepEqual(r.maior, { dia: 3, valor: 40 });
});

test("gastoPorDia em mês passado mostra o mês inteiro", () => {
  const r = gastoPorDia([t("2026-11-30", 7, "Lanche")], "2026-11", new Date("2026-12-05T10:00"));
  assert.equal(r.dias.length, 30);
  assert.equal(r.dias[29].valor, 7);
  assert.equal(r.maior.dia, 30);
});

test("gastoPorDia sem gastos não tem maior dia", () => {
  const r = gastoPorDia([], "2026-02", new Date("2026-12-05T10:00"));
  assert.equal(r.dias.length, 28);
  assert.equal(r.total, 0);
  assert.equal(r.maior, null);
});

test("maioresCompras traz as 3 maiores do mês, sem Contas nem Fatura", () => {
  const lista = [
    t("2026-12-01", 1500, "Contas", { descricao: "Aluguel" }),
    t("2026-12-02", 999, "Fatura", { descricao: "Fatura" }),
    t("2026-12-03", 134.9, "Outros", { descricao: "Planner" }),
    t("2026-12-04", 188.19, "Mercado", { descricao: "Mercado" }),
    t("2026-12-05", 19.9, "Lanche", { descricao: "Sorvete" }),
    t("2026-12-06", 150, "Outros", { descricao: "Gasolina", dono: "Diego" }),
    t("2026-11-30", 900, "Lazer", { descricao: "Mês passado" }),
  ];
  const r = maioresCompras(lista, "2026-12");
  assert.deepEqual(r.map((c) => [c.descricao, c.valor]), [["Mercado", 188.19], ["Gasolina", 150], ["Planner", 134.9]]);
  assert.equal(r[1].dono, "Diego");
});

test("maioresCompras com poucos gastos devolve só os que tem", () => {
  assert.equal(maioresCompras([t("2026-12-03", 10, "Lanche")], "2026-12").length, 1);
  assert.equal(maioresCompras([], "2026-12").length, 0);
});
