import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ordenarTabela, zona, destaques, fotoDoDia, posicoesNaFoto, evolucao, chave, diaLocal,
  campeoesDaChave, juntarCampeoes, virada, registrarNaCarreira, quadroDeHonra, gruposDaCopa,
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
  // outra final com os mesmos finalistas (outro placar) é outro título
  const r2 = campeoesDaChave([confs[0], { ...confs[1], ida1: 3, volta1: 1, ida2: 0, volta2: 0 }]);
  assert.notEqual(r2[0].chave, r[0].chave);
});

test("campeoesDaChave: o título não muda enquanto a chave antiga é apagada aos poucos", () => {
  const final = { fase: "Final", slot: 0, time1: "Goiás", time2: "Palmeiras", vencedor: "Goiás", ida1: 2, volta1: 1, ida2: 0, volta2: 1 };
  const cheia = [
    { fase: "Oitavas", slot: 0, time1: "Goiás", time2: "Bahia" }, { fase: "Oitavas", slot: 1, time1: "Palmeiras", time2: "Ceará" },
    { fase: "Quartas", slot: 0, time1: "Goiás", time2: "Sport" }, { fase: "Quartas", slot: 1, time1: "Palmeiras", time2: "Vasco" },
    { fase: "Semifinal", slot: 0, time1: "Goiás", time2: "Palmeiras" }, final,
  ];
  const chaves = new Set();
  for (let i = 0; i < cheia.length; i++) chaves.add(campeoesDaChave(cheia.slice(i))[0].chave);
  assert.equal(chaves.size, 1);
});

test("juntarCampeoes reconhece título salvo no formato antigo de chave", () => {
  const salvos = [{ torneio: "brasil", campeao: "Goiás", vice: "Palmeiras", chave: "brasil|Goiás|Palmeiras|1x9k2a", em: "2026-12-04" }];
  const atuais = campeoesDaChave([{ fase: "Final", slot: 0, time1: "Goiás", time2: "Palmeiras", vencedor: "Goiás", ida1: 2, volta1: 1, ida2: 0, volta2: 1 }]);
  assert.equal(juntarCampeoes(salvos, atuais, "2026-12-08").novos.length, 0);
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

// ── Quadro de honra (conta daqui pra frente) ──
const fim = fotoDoDia([
  time("Goiás", "Brasil", "A", 30, 10, 9, 3, 0, 20, 5),
  time("Bahia", "Brasil", "A", 20, 10, 6, 2, 2, 15, 9),
  time("Ceará", "Brasil", "A", 5, 10, 1, 2, 7, 5, 20),
  time("Sport", "Brasil", "B", 25, 10, 8, 1, 1, 18, 6),
  time("Vasco", "Brasil", "B", 2, 10, 0, 2, 8, 3, 22),
]);
const comeco = fotoDoDia([
  time("Goiás", "Brasil", "A", 0, 0, 0, 0, 0, 0, 0),
  time("Bahia", "Brasil", "A", 0, 0, 0, 0, 0, 0, 0),
  time("Sport", "Brasil", "A", 0, 0, 0, 0, 0, 0, 0),
  time("Ceará", "Brasil", "B", 0, 0, 0, 0, 0, 0, 0),
  time("Vasco", "Brasil", "B", 0, 0, 0, 0, 0, 0, 0),
]);

test("virada: soma de jogos cai pra menos da metade", () => {
  assert.equal(virada(fim, comeco), true);
  assert.equal(virada(fim, fim), false);
  const semUm = { ...fim }; delete semUm.vasco; // time saiu: soma cai um pouco, não é virada
  assert.equal(virada(fim, semUm), false);
  assert.equal(virada(null, comeco), false);
});

test("registrarNaCarreira guarda divisões vistas e a tabela final na virada", () => {
  let c = registrarNaCarreira(null, null, fim, null);
  assert.deepEqual(c.divisoes.sport, ["Brasil B"]);
  assert.equal(c.temporadas.length, 0);
  assert.equal(registrarNaCarreira(c, fim, fim, "2026-12-04"), null); // nada mudou
  c = registrarNaCarreira(c, fim, comeco, "2026-12-20");
  assert.deepEqual(c.divisoes.sport, ["Brasil B", "Brasil A"]);
  assert.equal(c.temporadas.length, 1);
  assert.equal(c.temporadas[0].fim, "2026-12-20");
  assert.deepEqual(c.temporadas[0].tabela["Brasil A"], ["goiás", "bahia", "ceará"]);
});

test("quadroDeHonra soma títulos, vices, subidas e quedas", () => {
  let c = registrarNaCarreira(null, null, fim, null);
  c = registrarNaCarreira(c, fim, comeco, "2026-12-20");
  const atuais = Object.entries(comeco).map(([slug, v]) => ({ slug, nome: slug[0].toUpperCase() + slug.slice(1), pais: v[0], divisao: v[1] }));
  const mm = [{ torneio: "brasil", campeao: "Goiás", vice: "Bahia" }];
  const q = quadroDeHonra(c, mm, atuais);
  assert.equal(q.temporadas, 1);
  const goias = q.titulos.find((x) => x.nome === "Goiás");
  assert.equal(goias.total, 2);
  assert.deepEqual(goias.onde, ["Brasil A", "Mata-mata Brasil"]);
  assert.equal(q.titulos[0].nome, "Goiás");
  assert.equal(q.vices.find((x) => x.nome === "Bahia").total, 2);
  assert.equal(q.titulos.find((x) => x.nome === "Sport").total, 1); // campeão da B
  assert.deepEqual(q.subidas.map((x) => x.nome), ["Sport"]);
  assert.deepEqual(q.quedas.map((x) => x.nome), ["Ceará"]);
  assert.deepEqual(q.nuncaCaiu.map((x) => x.nome).sort(), ["Bahia", "Goiás", "Sport"]);
  assert.deepEqual(q.nuncaA.map((x) => x.nome), ["Vasco"]);
});

test("registrarNaCarreira: carreira nova já na virada guarda também as divisões da temporada que acabou", () => {
  const c = registrarNaCarreira(null, fim, comeco, "2026-12-04");
  assert.deepEqual(c.divisoes["ceará"], ["Brasil A", "Brasil B"]);
  assert.deepEqual(c.divisoes.sport, ["Brasil B", "Brasil A"]);
  assert.equal(c.temporadas.length, 1);
});

const atuaisDe = (foto) => Object.entries(foto).map(([slug, v]) => ({ slug, nome: slug[0].toUpperCase() + slug.slice(1), pais: v[0], divisao: v[1] }));
const oficial = { ano: "2026", campeaoGeral: "Goiás", campeoesPorDivisao: { "Brasil-A": "Goiás", "Brasil-B": "Sport" } };

test("quadroDeHonra conta os campeões oficiais do encerramento (por divisão + geral) sem contar a liga duas vezes", () => {
  const c = registrarNaCarreira(registrarNaCarreira(null, null, fim, null), fim, comeco, "2026-12-20");
  const q = quadroDeHonra(c, [], atuaisDe(comeco), [oficial]);
  assert.equal(q.temporadas, 1);
  const goias = q.titulos.find((x) => x.nome === "Goiás");
  assert.equal(goias.total, 2);
  assert.deepEqual(goias.onde, ["Brasil A", "Campeão geral"]);
  assert.equal(q.titulos.find((x) => x.nome === "Sport").total, 1);
  // vice vem da tabela salva quando o 1º dela bate com o campeão oficial
  assert.equal(q.vices.find((x) => x.nome === "Bahia").total, 1);
  assert.equal(q.pendente, false);
});

test("quadroDeHonra: temporada oficial sem a virada registrada ainda → títulos aparecem e acessos ficam pendentes", () => {
  const c = registrarNaCarreira(null, null, fim, null);
  const q = quadroDeHonra(c, [], atuaisDe(fim), [oficial]);
  assert.equal(q.temporadas, 1);
  assert.equal(q.titulos.find((x) => x.nome === "Goiás").total, 2);
  assert.equal(q.pendente, true);
  assert.deepEqual(q.vices, []);
});

test("quadroDeHonra: vice da tabela salva é ignorado se o 1º dela não bate com o campeão oficial", () => {
  const c = registrarNaCarreira(registrarNaCarreira(null, null, fim, null), fim, comeco, "2026-12-20");
  const outro = { ...oficial, campeoesPorDivisao: { "Brasil-A": "Bahia", "Brasil-B": "Sport" } };
  const q = quadroDeHonra(c, [], atuaisDe(comeco), [outro]);
  assert.equal(q.vices.find((x) => x.nome === "Bahia"), undefined);
  assert.equal(q.vices.find((x) => x.nome === "Vasco").total, 1); // B: 1º Sport bate → vice Vasco
});

test("quadroDeHonra: temporadas antigas (só campeões) contam títulos, inclusive mata-mata, sem deixar nada pendente", () => {
  const c = registrarNaCarreira(null, null, fim, null);
  const antiga = { ano: "2019", antiga: true, campeoesPorDivisao: { "Brasil-A": "Goiás", "Mundo-A": "Vasco" }, mataMata: { brasil: "Bahia" } };
  const q = quadroDeHonra(c, [], atuaisDe(fim), [antiga]);
  assert.equal(q.temporadas, 1);
  assert.equal(q.pendente, false);
  assert.deepEqual(q.titulos.find((x) => x.nome === "Goiás").onde, ["Brasil A"]);
  assert.deepEqual(q.titulos.find((x) => x.nome === "Bahia").onde, ["Mata-mata Brasil"]);
});

// ── Copas ──
const jg = (grupo, rodada, t1, g1, t2, g2) => ({ torneio: "libertadores", fase: "Grupos", grupo, rodada, time1: t1, time2: t2,
  gols1: g1, gols2: g2, jogou1: g1 !== null, jogou2: g2 !== null });

test("gruposDaCopa: tabela por grupo (só jogos fechados) e jogos por rodada", () => {
  const conf = [
    jg("A", 1, "X", 2, "Y", 0), jg("A", 1, "Z", 1, "W", 1), jg("A", 2, "X", 0, "Z", null),
    jg("B", 1, "K", 3, "L", 1),
    { torneio: "libertadores", fase: "Quartas", slot: 0, time1: "X", time2: "K" },
    { torneio: "brasil", fase: "Final", slot: 0, time1: "X", time2: "Y" },
  ];
  const g = gruposDaCopa(conf, "libertadores");
  assert.deepEqual(g.map((x) => x.grupo), ["A", "B"]);
  assert.deepEqual(g[0].tabela.map((t) => [t.nome, t.pontos, t.jogos]), [["X", 3, 1], ["W", 1, 1], ["Z", 1, 1], ["Y", 0, 1]]);
  assert.deepEqual(g[0].rodadas.map((r) => [r.rodada, r.jogos.length]), [[1, 2], [2, 1]]);
});

test("chave ignora os jogos de grupo e a final única fecha com 1 jogo de cada lado", () => {
  const conf = [
    jg("A", 1, "X", 2, "Y", 0),
    { torneio: "libertadores", fase: "Final", slot: 0, time1: "X", time2: "K", ida1: 1, ida2: 1, pernas1: 1, pernas2: 1, jogoUnico: true },
  ];
  const fases = chave(conf, "libertadores");
  assert.deepEqual(fases.map((f) => f.fase), ["Final"]);
  assert.equal(fases[0].confrontos[0].completo, true);
  assert.equal(fases[0].confrontos[0].empateAgregado, true);
});

test("quadroDeHonra: campeão e vice das copas com o nome da copa", () => {
  const q = quadroDeHonra(null, [{ torneio: "libertadores", campeao: "Goiás", vice: "Bahia" }, { torneio: "sulamericana", campeao: "Goiás" }], atuaisDe(fim), []);
  assert.deepEqual(q.titulos.find((x) => x.nome === "Goiás").onde, ["Libertadores", "Sul-Americana"]);
  assert.deepEqual(q.vices.find((x) => x.nome === "Bahia").onde, ["Libertadores"]);
});
