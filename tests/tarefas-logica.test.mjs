import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DOIS, somarDias, somarMeses, diaDaSemana, diasEntre, feita, ultimaConclusao, proximaData,
  venceNoDia, atrasoDias, tarefasDoDia, proximas, recargaDaVirada, contagemDoDia,
  resumoPessoa, estatisticasTarefas, DANO_CASA, danoCasa, descreverRepeticao,
} from "../painel/tarefas/logica.js";

let seq = 0;
const t = (campos = {}) => ({ id: `t${++seq}`, nome: `Tarefa ${seq}`, hora: "", dano: 30, ...campos });
const st = (tasks = {}, log = {}) => ({
  owners: ["Diego", "Beatriz"],
  tasks: { Diego: [], Beatriz: [], Dois: [], ...tasks },
  log,
});
const marca = (log, dia, lista, id, valor = true) => {
  log[dia] = log[dia] || {};
  log[dia][lista] = log[dia][lista] || {};
  log[dia][lista][id] = valor;
  return log;
};

test("datas: somar dias e meses, dia da semana", () => {
  assert.equal(somarMeses("2027-01-31", 1), "2027-02-28");
  assert.equal(somarMeses("2028-01-31", 1), "2028-02-29");
  assert.equal(somarMeses("2026-11-15", 3), "2027-02-15");
  assert.equal(somarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(somarDias("2026-12-03", -3), "2026-11-30");
  assert.equal(diaDaSemana("2026-12-07"), 1);
  assert.equal(diasEntre("2026-11-27", "2026-12-03"), 6);
});

test("feita aceita true e {por,hora}", () => {
  const log = {};
  marca(log, "2026-12-03", "Diego", "a");
  marca(log, "2026-12-03", DOIS, "b", { por: "Beatriz", hora: "20:14" });
  assert.equal(feita(log, "Diego", "a", "2026-12-03"), true);
  assert.equal(feita(log, DOIS, "b", "2026-12-03"), true);
  assert.equal(feita(log, "Beatriz", "a", "2026-12-03"), false);
  assert.equal(feita(log, "Diego", "a", "2026-12-02"), false);
});

test("semana vence só nos dias escolhidos", () => {
  const sem = t({ repete: { tipo: "semana", dias: [1, 3, 5] } });
  assert.equal(venceNoDia(sem, {}, "Diego", "2026-12-07"), true);
  assert.equal(venceNoDia(sem, {}, "Diego", "2026-12-08"), false);
});

test("diária vence sempre, menos antes de criadoEm", () => {
  const d = t({ criadoEm: "2026-12-02" });
  assert.equal(venceNoDia(d, {}, "Diego", "2026-12-01"), false);
  assert.equal(venceNoDia(d, {}, "Diego", "2026-12-02"), true);
  assert.equal(venceNoDia(t(), {}, "Diego", "2020-01-01"), true);
});

test("intervalo com primeira vez no futuro não vence hoje e aparece em próximas", () => {
  const colchao = t({ repete: { tipo: "intervalo", cada: 3, unidade: "mes", inicio: "2027-02-15" } });
  const estado = st({ Diego: [colchao] });
  assert.equal(venceNoDia(colchao, {}, "Diego", "2026-12-03"), false);
  assert.deepEqual(tarefasDoDia(estado, "Diego", "2026-12-03"), []);
  const p = proximas(estado, "2026-12-03");
  assert.equal(p.length, 1);
  assert.equal(p[0].task.id, colchao.id);
  assert.equal(p[0].lista, "Diego");
  assert.equal(p[0].quando, "2027-02-15");
});

test("intervalo conta a partir da última conclusão e mostra atraso", () => {
  const roupa = t({ repete: { tipo: "intervalo", cada: 1, unidade: "semana", inicio: "2026-11-01" } });
  const log = marca({}, "2026-11-20", "Beatriz", roupa.id);
  assert.equal(ultimaConclusao(log, "Beatriz", roupa.id, "2026-12-03"), "2026-11-20");
  assert.equal(proximaData(roupa, log, "Beatriz", "2026-12-03"), "2026-11-27");
  assert.equal(venceNoDia(roupa, log, "Beatriz", "2026-11-26"), false);
  assert.equal(venceNoDia(roupa, log, "Beatriz", "2026-11-27"), true);
  assert.equal(atrasoDias(roupa, log, "Beatriz", "2026-12-03"), 6);

  marca(log, "2026-12-03", "Beatriz", roupa.id);
  const estado = st({ Beatriz: [roupa] }, log);
  const hoje = tarefasDoDia(estado, "Beatriz", "2026-12-03");
  assert.equal(hoje.length, 1);
  assert.equal(hoje[0].feita, true);
  assert.equal(hoje[0].atraso, 0);
  assert.equal(venceNoDia(roupa, log, "Beatriz", "2026-12-04"), false);
  assert.equal(proximaData(roupa, log, "Beatriz", "2026-12-04"), "2026-12-10");
});

test("diária e semanal não têm atraso nem próxima data", () => {
  assert.equal(atrasoDias(t(), {}, "Diego", "2026-12-03"), 0);
  assert.equal(proximaData(t(), {}, "Diego", "2026-12-03"), null);
});

test("tarefasDoDia: pendentes por hora, sem hora no fim, feitas por último, com quem fez", () => {
  const noite = t({ hora: "21:00" });
  const manha = t({ hora: "08:00" });
  const semHora = t();
  const feitaJa = t({ hora: "07:00" });
  const log = marca({}, "2026-12-03", "Diego", feitaJa.id);
  const r = tarefasDoDia(st({ Diego: [noite, semHora, feitaJa, manha] }, log), "Diego", "2026-12-03");
  assert.deepEqual(r.map((x) => x.task.id), [manha.id, noite.id, semHora.id, feitaJa.id]);
  assert.deepEqual(r.map((x) => x.feita), [false, false, false, true]);

  const louca = t();
  const log2 = marca({}, "2026-12-03", DOIS, louca.id, { por: "Beatriz", hora: "20:14" });
  const dois = tarefasDoDia(st({ Dois: [louca] }, log2), DOIS, "2026-12-03");
  assert.equal(dois[0].por, "Beatriz");
  assert.equal(tarefasDoDia(st({ Diego: [manha] }), "Diego", "2026-12-03")[0].por, null);
});

test("próximas: semanal com o próximo dia que vence, ordenado por data", () => {
  const sem = t({ repete: { tipo: "semana", dias: [1] } }); // segunda
  const intv = t({ repete: { tipo: "intervalo", cada: 10, unidade: "dia", inicio: "2026-12-05" } });
  const r = proximas(st({ Beatriz: [sem], Dois: [intv] }), "2026-12-03"); // quinta
  assert.deepEqual(r.map((x) => [x.task.id, x.lista, x.quando]), [
    [intv.id, DOIS, "2026-12-05"],
    [sem.id, "Beatriz", "2026-12-07"],
  ]);
});

test("recarga da virada: diárias e semanais que venciam, dos dois uma vez, intervalos nunca, respeita criadoEm", () => {
  const diaria = t({ dano: 30 });
  const semanal = t({ dano: 55, repete: { tipo: "semana", dias: [1, 3, 5] } });
  const intervalo = t({ dano: 80, repete: { tipo: "intervalo", cada: 1, unidade: "dia", inicio: "2026-11-01" } });
  const dois = t({ dano: 15 });
  const nova = t({ dano: 10, criadoEm: "2026-12-02" });
  const log = marca({}, "2026-12-01", "Diego", diaria.id);
  const estado = st({ Diego: [diaria, nova], Beatriz: [semanal, intervalo], Dois: [dois] }, log);
  assert.equal(recargaDaVirada(estado, "2026-12-01", "2026-12-03"), 30 + 55 + 15 * 2 + 10);
  assert.equal(recargaDaVirada(estado, "2026-12-03", "2026-12-03"), 0);
});

test("recarga da virada: tarefa sem dano conta 30 e o laço para em 60 dias", () => {
  const semDano = t({ dano: undefined });
  assert.equal(recargaDaVirada(st({ Diego: [semDano] }), "2026-12-01", "2026-12-02"), 30);
  const um = t({ dano: 1 });
  assert.equal(recargaDaVirada(st({ Diego: [um] }), somarDias("2026-12-03", -100), "2026-12-03"), 60);
});

test("contagemDoDia considera só o que vence no dia", () => {
  const diaria = t();
  const sem = t({ repete: { tipo: "semana", dias: [1] } });
  const log = marca({}, "2026-12-03", "Diego", diaria.id);
  assert.deepEqual(contagemDoDia(st({ Diego: [diaria, sem] }, log), "Diego", "2026-12-03"), { feitas: 1, total: 1 });
});

test("resumoPessoa: tarefa dos dois conta para quem fez", () => {
  const louca = t();
  const log = marca({}, "2026-12-03", DOIS, louca.id, { por: "Diego", hora: "10:00" });
  marca(log, "2026-12-02", "Diego", "x");
  const estado = st({ Dois: [louca] }, log);
  const diego = resumoPessoa(estado, "Diego", "2026-12-03");
  const bia = resumoPessoa(estado, "Beatriz", "2026-12-03");
  assert.equal(diego.historico["2026-12-03"], 1);
  assert.equal(diego.sequencia, 2);
  assert.equal(diego.recorde, 2);
  assert.equal(bia.historico["2026-12-03"] || 0, 0);
  assert.equal(bia.sequencia, 0);
  assert.equal(Object.keys(diego.historico).length, 30);
});

test("resumoPessoa: hoje ainda zerado não quebra a sequência de ontem", () => {
  const log = marca({}, "2026-12-02", "Beatriz", "a");
  marca(log, "2026-12-01", "Beatriz", "a");
  marca(log, "2026-11-20", "Beatriz", "a");
  const r = resumoPessoa(st({}, log), "Beatriz", "2026-12-03");
  assert.equal(r.sequencia, 2);
  assert.equal(r.recorde, 2);
});

test("estatisticasTarefas: percentual sobre os dias em que vencia; intervalo sem percentual", () => {
  const sem = t({ repete: { tipo: "semana", dias: [1, 3, 5] } });
  const intv = t({ repete: { tipo: "intervalo", cada: 1, unidade: "mes", inicio: "2026-11-01" } });
  const log = marca({}, "2026-12-02", "Diego", sem.id);
  marca(log, "2026-12-04", "Diego", sem.id);
  marca(log, "2026-12-05", "Diego", intv.id);
  const r = estatisticasTarefas(st({ Diego: [intv, sem] }, log), "Diego", "2026-12-07", 7);
  assert.equal(r[0].task.id, sem.id);
  assert.equal(r[0].vencia, 3);
  assert.equal(r[0].feitas, 2);
  assert.equal(r[0].pct, 67);
  assert.equal(r[1].task.id, intv.id);
  assert.equal(r[1].pct, null);
  assert.equal(r[1].feitas, 1);
});

test("dano da Casa por urgência", () => {
  assert.deepEqual(DANO_CASA, { urgente: 80, logo: 55, quando_der: 30 });
  assert.equal(danoCasa("urgente"), 80);
  assert.equal(danoCasa("logo"), 55);
  assert.equal(danoCasa("quando_der"), 30);
  assert.equal(danoCasa(null), 30);
  assert.equal(danoCasa(undefined), 30);
});

test("descreverRepeticao", () => {
  assert.equal(descreverRepeticao(undefined), "");
  assert.equal(descreverRepeticao({ tipo: "diaria" }), "");
  assert.equal(descreverRepeticao({ tipo: "semana", dias: [5, 1, 3] }), "seg · qua · sex");
  assert.equal(descreverRepeticao({ tipo: "semana", dias: [0, 6] }), "sáb · dom");
  assert.equal(descreverRepeticao({ tipo: "intervalo", cada: 3, unidade: "mes" }), "a cada 3 meses");
  assert.equal(descreverRepeticao({ tipo: "intervalo", cada: 2, unidade: "semana" }), "a cada 2 semanas");
  assert.equal(descreverRepeticao({ tipo: "intervalo", cada: 10, unidade: "dia" }), "a cada 10 dias");
  assert.equal(descreverRepeticao({ tipo: "intervalo", cada: 1, unidade: "semana" }), "toda semana");
  assert.equal(descreverRepeticao({ tipo: "intervalo", cada: 1, unidade: "mes" }), "todo mês");
  assert.equal(descreverRepeticao({ tipo: "intervalo", cada: 1, unidade: "dia" }), "todo dia");
});
