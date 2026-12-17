import { test } from "node:test";
import assert from "node:assert/strict";
import {
  quandoJogo,
  linhasDaGviz, timesDaClassificacao, ordenarValorant, daRegiao, destaquesValorant, lerData, lerHora,
  proximosJogos, anoPorTime, campanhas, campeoesDoAno, titulosDaLiga, normalizarRegiao,
} from "../painel/valorant/logica.js";

const gviz = (rows) => `/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify({ status: "ok", table: { rows: rows.map((r) => ({ c: r.map((v) => (v == null ? null : { v })) })) } })});`;

test("linhasDaGviz tira o JSON do embrulho do Google", () => {
  assert.deepEqual(linhasDaGviz(gviz([["a", 1, null]])), [["a", 1, ""]]);
  assert.throws(() => linhasDaGviz("nada"));
});

const linha = (nome, p, v, d, mg, mp, reg) => ["https://x/l.png", nome, p, v, d, v + d, mg, mp, mg - mp, mg + mp, "", `${nome} 2 X 0`, reg, "", ""];

test("timesDaClassificacao lê colunas, ignora cabeçalho e calcula % e saldo", () => {
  const t = timesDaClassificacao([["logo", "time"], linha("G2", 39, 14, 5, 31, 11, "AMÉRICAS"), linha("FNC", 27, 9, 5, 21, 13, "eme")]);
  assert.equal(t.length, 2);
  assert.equal(t[0].saldo, 20);
  assert.equal(t[0].aproveitamento, 74);
  assert.equal(t[1].regiao, "EMEA");
  assert.equal(timesDaClassificacao([["javascript:alert(1)", "X", 1]])[0].logo, "");
});

test("ordenarValorant: pontos, depois saldo de mapas", () => {
  const t = timesDaClassificacao([linha("A", 10, 3, 1, 6, 4, "EMEA"), linha("B", 10, 3, 1, 7, 2, "EMEA"), linha("C", 12, 4, 0, 8, 1, "CHINA")]);
  assert.deepEqual(ordenarValorant(t).map((x) => x.nome), ["C", "B", "A"]);
  assert.deepEqual(daRegiao(t, "CHINA").map((x) => x.nome), ["C"]);
  assert.equal(daRegiao(t, "TODOS").length, 3);
  const d = destaquesValorant(t);
  assert.equal(d[0].time.nome, "C");
  assert.equal(d.length, 4);
  assert.deepEqual(destaquesValorant([]), []);
});

test("lerData entende dd/mm/aaaa, dd/mm sem ano e Date() do gviz", () => {
  const hoje = new Date(2026, 11, 17);
  assert.deepEqual(lerData("18/12/2026", hoje), new Date(2026, 11, 18));
  assert.deepEqual(lerData("19/12", hoje), new Date(2026, 11, 19));
  assert.deepEqual(lerData("05/01", hoje), new Date(2027, 0, 5));
  assert.deepEqual(lerData("Date(2026,11,20)", hoje), new Date(2026, 11, 20));
  assert.equal(lerData("amanhã", hoje), null);
  assert.equal(lerHora("10:00:00"), "10:00");
  assert.equal(lerHora("Date(1899,11,30,5,0,0)"), "05:00");
});

test("proximosJogos tira os que já passaram e ordena", () => {
  const hoje = new Date(2026, 11, 18, 15);
  const j = proximosJogos([["17/12/2026", "10:00:00", "A", "B"], ["19/12", "05:00:00", "C", "D"], ["18/12/2026", "16:00:00", "E", "F"], ["18/12/2026", "", "", ""]], hoje);
  assert.deepEqual(j.map((x) => x.a), ["E", "C"]);
});

test("anoPorTime e campeoesDoAno leem as abas de 2026", () => {
  const ano = anoPorTime([["time"], ["LOUD", "AMÉRICAS", "37", "22", "15", "59", "49", "45", "4", "6", "1", "VCT Champions 2026", "Stage 2 | EWC"],
    ["BBL", "EMEA", "37", "23", "14", "62", "56", "41", "15", "9", "3", "A | B | C", ""]]);
  assert.equal(ano[0].nome, "BBL");
  assert.deepEqual(ano[1].vice, ["Stage 2", "EWC"]);
  const c = campanhas([
    ["LOUD", "AMÉRICAS", "VCT Champions 2026", "VCT", "12/09/2026", "05/10/2026", "6", "5", "1", "12", "6", "Campeão"],
    ["Vitality", "EMEA", "VCT Champions 2026", "VCT", "12/09/2026", "05/10/2026", "6", "4", "2", "9", "7", "Vice"],
    ["NRG", "AMÉRICAS", "VCT Americas Kickoff 2026", "VCT", "16/01/2026", "14/02/2026", "8", "6", "2", "13", "6", "Campeão"],
    ["BBL", "EMEA", "Esports World Cup EMEA Qualifier 2026", "fora do VCT", "01/05/2026", "03/05/2026", "3", "3", "0", "6", "1", "Campeão"],
    ["Fnatic", "EMEA", "Red Bull Home Ground 2026", "fora do VCT", "10/12/2026", "13/12/2026", "4", "4", "0", "9", "2", "Campeão"],
  ]);
  const vct = campeoesDoAno(c);
  assert.deepEqual(vct.map((x) => x.campeao), ["LOUD", "NRG"]);
  assert.equal(vct[0].vice, "Vitality");
  assert.deepEqual(campeoesDoAno(c, { soVct: false }).map((x) => x.campeao), ["Fnatic", "LOUD", "NRG"]);
});

test("titulosDaLiga agrupa por temporada, geral antes das regiões", () => {
  const t = titulosDaLiga([["temporada"], ["2026", "17/12/2026", "CHINA", "TYLOO", "30", "EDG"], ["2026", "17/12/2026", "GERAL", "G2", "39", "VIT"],
    ["2027", "10/12/2027", "GERAL", "LOUD", "40", ""]]);
  assert.deepEqual(t.map((s) => s.temporada), ["2027", "2026"]);
  assert.deepEqual(t[1].campeoes.map((c) => c.liga), ["GERAL", "CHINA"]);
  assert.equal(normalizarRegiao("pacifico"), "PACÍFICO");
});

test("linhasDaGviz usa o texto formatado das datas", () => {
  const t = `x(${JSON.stringify({ table: { rows: [{ c: [{ v: "Date(2026,0,16)", f: "16/01/2026" }, { v: 0.684, f: "68,40%" }] }] } })});`;
  assert.deepEqual(linhasDaGviz(t), [["16/01/2026", 0.684]]);
});

test("quandoJogo diz hoje, amanhã ou a data", () => {
  const hoje = new Date(2026, 11, 17, 15, 0);
  assert.equal(quandoJogo({ data: new Date(2026, 11, 17), hora: "19:00" }, hoje), "hoje 19:00");
  assert.equal(quandoJogo({ data: new Date(2026, 11, 18), hora: "05:00" }, hoje), "amanhã 05:00");
  assert.equal(quandoJogo({ data: new Date(2027, 0, 11), hora: "" }, hoje), "11/01");
});
