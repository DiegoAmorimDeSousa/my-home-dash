import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ordenarTabela, zona, destaques, fotoDoDia, posicoesNaFoto, evolucao, chave, diaLocal,
  campeoesDaChave, juntarCampeoes,
} from "../painel/futebol/logica.js";
import { divisoesDe, alocarDivisao } from "../painel/futebol/divisoes.js";

const time = (nome, pais, divisao, pontos, jogos, vitorias, empates, derrotas, golsMarcados, golsSofridos) => ({
  nome, slug: nome.toLowerCase(), pais, divisao, pontos, jogos, vitorias, empates, derrotas, golsMarcados, golsSofridos,
  saldoGols: golsMarcados - golsSofridos, aproveitamento: jogos ? Math.round((pontos / (jogos * 3)) * 1000) / 10 : 0,
});

test("ordenarTabela desempata por saldo e gols", () => {
  const a = time("A", "Brasil", "A", 10, 5, 3, 1, 1, 9, 4);
  const b = time("B", "Brasil", "A", 10, 5, 3, 1, 1, 12, 7);
  const c = time("C", "Brasil", "A", 10, 5, 3, 1, 1, 10, 3);
  assert.deepEqual(ordenarTabela([a, b, c]).map((t) => t.nome), ["C", "B", "A"]);
});

test("zona", () => {
  assert.equal(zona(1, 30), "lider");
  assert.equal(zona(6, 30), "g6");
  assert.equal(zona(7, 30), "");
  assert.equal(zona(25, 30), "z6");
  assert.equal(zona(24, 30), "");
  assert.equal(zona(10, 10), "");
});

test("destaques ignora quem não jogou e escolhe os extremos", () => {
  const lista = [
    time("Forte", "Brasil", "A", 20, 8, 6, 2, 0, 20, 5),
    time("Fraco", "Brasil", "A", 4, 8, 1, 1, 6, 6, 18),
    time("Novo", "Brasil", "A", 0, 0, 0, 0, 0, 0, 0),
  ];
  const d = destaques(lista);
  assert.deepEqual(d.map((x) => x.rotulo), ["Mais vitórias", "Melhor ataque", "Melhor defesa", "Maior saldo", "Melhor aproveitamento", "Pior defesa"]);
  assert.equal(d.find((x) => x.id === "gs_min").time.nome, "Forte");
  assert.equal(d.find((x) => x.id === "gs_max").time.nome, "Fraco");
  assert.equal(d.find((x) => x.id === "gs_max").valor, 18);
});

test("destaques vazio no começo da temporada", () => {
  assert.deepEqual(destaques([time("X", "Brasil", "A", 0, 0, 0, 0, 0, 0, 0)]), []);
});

test("fotoDoDia e posicoesNaFoto", () => {
  const f = fotoDoDia([
    time("A", "Brasil", "A", 3, 1, 1, 0, 0, 2, 1),
    time("B", "Brasil", "A", 6, 2, 2, 0, 0, 4, 1),
    time("M", "Mundo", "A", 9, 3, 3, 0, 0, 5, 0),
  ]);
  assert.deepEqual(f.a, ["Brasil", "A", 3, 1, 1, 0, 0, 2, 1]);
  assert.deepEqual(posicoesNaFoto(f, "Brasil", "A"), { b: 1, a: 2 });
});

test("evolucao segue posições e corta na virada de temporada", () => {
  const foto = (lista) => fotoDoDia(lista);
  const d1 = foto([time("A", "Brasil", "A", 3, 1, 1, 0, 0, 2, 1), time("B", "Brasil", "A", 0, 1, 0, 0, 1, 1, 2)]);
  const d2 = foto([time("A", "Brasil", "A", 3, 2, 1, 0, 1, 3, 4), time("B", "Brasil", "A", 3, 2, 1, 0, 1, 4, 3)]);
  const d3 = foto([time("A", "Brasil", "A", 3, 3, 1, 0, 2, 3, 6), time("B", "Brasil", "A", 6, 3, 2, 0, 1, 6, 3), time("C", "Brasil", "A", 3, 1, 1, 0, 0, 1, 0)]);
  const r = evolucao([{ dia: "2026-12-01", times: d1 }, { dia: "2026-12-02", times: d2 }, { dia: "2026-12-03", times: d3 }], "Brasil", "A");
  assert.deepEqual(r.dias, ["2026-12-01", "2026-12-02", "2026-12-03"]);
  assert.deepEqual(r.series.b, [2, 1, 1]);
  assert.deepEqual(r.series.c, [null, null, 2]);
  const zerado = foto([time("A", "Brasil", "A", 0, 0, 0, 0, 0, 0, 0), time("B", "Brasil", "A", 0, 0, 0, 0, 0, 0, 0)]);
  const r2 = evolucao([{ dia: "2026-12-01", times: d1 }, { dia: "2026-12-02", times: d2 }, { dia: "2026-12-03", times: zerado }], "Brasil", "A");
  assert.deepEqual(r2.dias, ["2026-12-03"]);
});

test("chave ordena fases e calcula agregado", () => {
  const confs = [
    { fase: "Final", slot: 0, time1: "X", time2: "Y" },
    { fase: "Quartas", slot: 1, time1: "C", time2: "D", ida1: 1, volta1: 0, ida2: 0, volta2: 0, pernas1: 1, pernas2: 1 },
    { fase: "Oitavas", slot: 1, time1: "A", time2: "B", ida1: 2, volta1: 0, ida2: 1, volta2: 1, pernas1: 2, pernas2: 2, torneio: "brasil" },
    { fase: "Oitavas", slot: 0, time1: "E", time2: "", bye: true, vencedor: "E" },
    { fase: "Oitavas", slot: 0, time1: "Z", time2: "W", torneio: "mundo" },
  ];
  const k = chave(confs, "brasil");
  assert.deepEqual(k.map((f) => f.fase), ["Oitavas", "Quartas", "Final"]);
  const [bye, ab] = k[0].confrontos;
  assert.equal(bye.time1, "E");
  assert.equal(bye.completo, false);
  assert.deepEqual([ab.agregado1, ab.agregado2, ab.empateAgregado, ab.completo], [2, 2, true, true]);
  const cd = k[1].confrontos[0];
  assert.deepEqual([cd.empateAgregado, cd.completo], [false, false]);
  assert.equal(chave(confs, "mundo")[0].confrontos.length, 1);
});

test("divisoes: alocarDivisao pula divisão cheia", () => {
  const cheia = Array.from({ length: 30 }, (_, i) => time(`T${i}`, "Brasil", "A", 0, 0, 0, 0, 0, 0, 0));
  assert.equal(alocarDivisao(cheia, "Brasil", "A"), "B");
  assert.deepEqual(divisoesDe([], "Mundo"), ["A"]);
});

test("diaLocal", () => {
  assert.equal(diaLocal(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
});

test("campeoesDaChave pega o vencedor da Final de cada torneio", () => {
  const confs = [
    { fase: "Fase de 32", slot: 0, time1: "Goiás", time2: "Bahia" },
    { fase: "Final", slot: 0, time1: "Goiás", time2: "Palmeiras", vencedor: "Goiás" },
    { fase: "Final", slot: 0, time1: "", time2: "", vencedor: "", torneio: "mundo" },
  ];
  const r = campeoesDaChave(confs);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].torneio, r[0].campeao, r[0].vice], ["brasil", "Goiás", "Palmeiras"]);
  assert.ok(r[0].chave.startsWith("brasil|Goiás|Palmeiras|"));
  // outra chave (outros jogos na 1ª fase) com a mesma final é outro título
  const r2 = campeoesDaChave([{ ...confs[0], time2: "Ceará" }, confs[1]]);
  assert.notEqual(r2[0].chave, r[0].chave);
});

test("juntarCampeoes não duplica e põe os novos primeiro", () => {
  const salvos = [{ torneio: "brasil", campeao: "Flamengo", vice: "Bahia", chave: "k1", em: "2026-10-01" }];
  const atuais = [{ torneio: "brasil", campeao: "Goiás", vice: "Palmeiras", chave: "k2" }];
  const { lista, novos } = juntarCampeoes(salvos, atuais, "2026-12-04");
  assert.deepEqual(lista.map((c) => c.campeao), ["Goiás", "Flamengo"]);
  assert.equal(novos.length, 1);
  assert.equal(novos[0].em, "2026-12-04");
  const de2 = juntarCampeoes(lista, atuais, "2026-12-10");
  assert.equal(de2.novos.length, 0);
  assert.equal(de2.lista.length, 2);
});
