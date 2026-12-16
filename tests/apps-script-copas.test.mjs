// Funções puras das copas no Apps Script (apps-script/futebol.gs), rodadas no
// Node: o .gs é JavaScript comum; as funções do Google só são chamadas em
// tempo de execução, então carregar o arquivo não precisa delas.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const ctx = vm.createContext({});
vm.runInContext(fs.readFileSync(new URL("../apps-script/futebol.gs", import.meta.url), "utf8"), ctx);
// Arrays do vm têm outro protótipo: passa o resultado por JSON pra comparar.
const brutos = vm.runInContext("({ montarCopas, proximoJogoDoGrupo, classificarGrupos, classificadosDaCopa, montarMataMataCopa, vencedorDoConfronto, limitePernas, listasDaFoto })", ctx);
const gs = Object.fromEntries(Object.entries(brutos).map(([k, f]) => [k, (...a) => { const r = f(...a); return r === undefined ? r : JSON.parse(JSON.stringify(r)); }]));

const BR = Array.from({ length: 12 }, (_, i) => `BR${i + 1}`);
const MU = Array.from({ length: 12 }, (_, i) => `MU${i + 1}`);
let semente = 1;
const rng = () => { semente = (semente * 16807) % 2147483647; return (semente - 1) / 2147483646; };

test("montarCopas: Libertadores 1º–6º e Sul-Americana 7º–12º, 3 grupos de 4 com 2 de cada país", () => {
  const docs = gs.montarCopas({ brasil: BR, mundo: MU }, rng);
  for (const [copa, de, ate] of [["libertadores", 0, 6], ["sulamericana", 6, 12]]) {
    const jogos = docs.filter((d) => d.dados.torneio === copa).map((d) => d.dados);
    assert.equal(jogos.length, 36);
    assert.ok(jogos.every((j) => j.fase === "Grupos" && j.gols1 === null && j.jogou1 === false));
    const times = new Set(jogos.flatMap((j) => [j.time1, j.time2]));
    assert.deepEqual([...times].sort(), [...BR.slice(de, ate), ...MU.slice(de, ate)].sort());
    for (const g of ["A", "B", "C"]) {
      const doGrupo = [...new Set(jogos.filter((j) => j.grupo === g).flatMap((j) => [j.time1, j.time2]))];
      assert.equal(doGrupo.length, 4);
      assert.equal(doGrupo.filter((t) => t.startsWith("BR")).length, 2);
      // potes: um dos 3 melhores e um dos 3 seguintes de cada país
      const pos = (t) => Number(t.slice(2)) - de;
      assert.equal(doGrupo.filter((t) => t.startsWith("BR") && pos(t) <= 3).length, 1);
      assert.equal(doGrupo.filter((t) => t.startsWith("MU") && pos(t) <= 3).length, 1);
      // turno e returno: 6 rodadas, cada time joga 1 vez por rodada
      for (const t of doGrupo) {
        const rodadas = jogos.filter((j) => j.time1 === t || j.time2 === t).map((j) => j.rodada).sort();
        assert.deepEqual(rodadas, [1, 2, 3, 4, 5, 6]);
      }
    }
  }
  assert.equal(new Set(docs.map((d) => d.id)).size, docs.length);
});

test("proximoJogoDoGrupo: o jogo de menor rodada que o time ainda não jogou", () => {
  const jogos = [
    { obj: { fase: "Grupos", rodada: 2, time1: "X", time2: "Y", jogou1: false, jogou2: false } },
    { obj: { fase: "Grupos", rodada: 1, time1: "Z", time2: "X", jogou1: true, jogou2: true } },
    { obj: { fase: "Grupos", rodada: 3, time1: "Y", time2: "X", jogou1: false, jogou2: false } },
  ];
  assert.equal(gs.proximoJogoDoGrupo(jogos, "X").obj.rodada, 2);
  assert.equal(gs.proximoJogoDoGrupo(jogos, "Z"), null);
});

// Grupo fechado: resultados por jogo [time1, gols1, time2, gols2]
const jogo = (grupo, t1, g1, t2, g2) => ({ fase: "Grupos", grupo, time1: t1, time2: t2, gols1: g1, gols2: g2, jogou1: true, jogou2: true });

test("classificarGrupos: pontos, saldo, gols; classificados = 1º e 2º de cada grupo + 2 melhores 3º, por campanha", () => {
  const jogos = [
    // A: A1 9 pts, A2 6, A3 3 (saldo -1), A4 0
    jogo("A", "A1", 2, "A2", 0), jogo("A", "A1", 1, "A3", 0), jogo("A", "A1", 3, "A4", 0),
    jogo("A", "A2", 2, "A3", 0), jogo("A", "A2", 1, "A4", 0), jogo("A", "A3", 2, "A4", 0),
    // B: B1 7, B2 4 (saldo +1), B3 4 (saldo -1), B4 1
    jogo("B", "B1", 1, "B2", 1), jogo("B", "B1", 2, "B3", 0), jogo("B", "B1", 1, "B4", 0),
    jogo("B", "B2", 0, "B3", 1), jogo("B", "B2", 2, "B4", 0), jogo("B", "B3", 0, "B4", 0),
    // C: C1 9, C2 6, C3 1, C4 1
    jogo("C", "C1", 4, "C2", 0), jogo("C", "C1", 1, "C3", 0), jogo("C", "C1", 1, "C4", 0),
    jogo("C", "C2", 1, "C3", 0), jogo("C", "C2", 1, "C4", 0), jogo("C", "C3", 0, "C4", 0),
  ];
  const g = gs.classificarGrupos(jogos);
  assert.deepEqual(g.A.map((t) => t.nome), ["A1", "A2", "A3", "A4"]);
  assert.deepEqual(g.B.map((t) => t.nome), ["B1", "B2", "B3", "B4"]);
  assert.equal(g.A[0].pontos, 9);
  const seeds = gs.classificadosDaCopa(g);
  assert.equal(seeds.length, 8);
  assert.deepEqual(seeds.slice(0, 3).sort(), ["A1", "B1", "C1"]);
  assert.deepEqual(seeds.slice(3, 6).sort(), ["A2", "B2", "C2"]);
  assert.deepEqual(seeds.slice(6), ["B3", "A3"]); // melhores 3º: B3 (4 pts) e A3 (3 pts); C3 (1) fica fora
});

test("montarMataMataCopa: quartas 1×8, 4×5, 2×7, 3×6 com sementes; semi; final em jogo único", () => {
  const seeds = ["S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"];
  const docs = gs.montarMataMataCopa("libertadores", seeds);
  const q = docs.filter((d) => d.dados.fase === "Quartas").sort((a, b) => a.dados.slot - b.dados.slot).map((d) => d.dados);
  assert.deepEqual(q.map((c) => [c.time1, c.time2]), [["S1", "S8"], ["S4", "S5"], ["S2", "S7"], ["S3", "S6"]]);
  assert.deepEqual(q.map((c) => [c.seed1, c.seed2]), [[1, 8], [4, 5], [2, 7], [3, 6]]);
  assert.deepEqual(q.map((c) => [c.proximaFase, c.proximoSlot]), [["Semifinal", 0], ["Semifinal", 0], ["Semifinal", 1], ["Semifinal", 1]]);
  const final = docs.find((d) => d.dados.fase === "Final");
  assert.equal(final.id, "libertadores-2-0");
  assert.equal(final.dados.jogoUnico, true);
  assert.equal(docs.length, 7);
  assert.ok(docs.every((d) => d.dados.torneio === "libertadores"));
});

test("vencedorDoConfronto: agregado; empate → melhor semente; sem semente → null (desempate por pontos fora)", () => {
  assert.equal(gs.vencedorDoConfronto({ time1: "A", time2: "B", ida1: 2, volta1: 1, ida2: 1, volta2: 1 }), "A");
  assert.equal(gs.vencedorDoConfronto({ time1: "A", time2: "B", ida1: 1, volta1: 1, ida2: 1, volta2: 1, seed1: 5, seed2: 4 }), "B");
  assert.equal(gs.vencedorDoConfronto({ time1: "A", time2: "B", ida1: 1, ida2: 1, jogoUnico: true, seed1: 1, seed2: 3 }), "A");
  assert.equal(gs.vencedorDoConfronto({ time1: "A", time2: "B", ida1: 0, volta1: 0, ida2: 0, volta2: 0 }), null);
  assert.equal(gs.limitePernas({ jogoUnico: true }), 1);
  assert.equal(gs.limitePernas({}), 2);
});

test("listasDaFoto: 12 primeiros do Brasil A e do Mundo A, em ordem, com o nome do time", () => {
  const foto = {}, nomes = {};
  for (let i = 1; i <= 14; i++) {
    foto[`br-${i}`] = ["Brasil", "A", 100 - i, 30, 0, 0, 0, 40, 20]; nomes[`br-${i}`] = `BR ${i}`;
    foto[`mu-${i}`] = ["Mundo", "A", 50, 30, 0, 0, 0, 40 - i, 10]; nomes[`mu-${i}`] = `MU ${i}`;
  }
  foto["br-b"] = ["Brasil", "B", 999, 30, 0, 0, 0, 90, 0]; nomes["br-b"] = "Da B";
  const l = gs.listasDaFoto(foto, nomes);
  assert.deepEqual(l.brasil, Array.from({ length: 12 }, (_, i) => `BR ${i + 1}`));
  assert.deepEqual(l.mundo, Array.from({ length: 12 }, (_, i) => `MU ${i + 1}`)); // empate em pontos → saldo
});

// ── Simulação de ponta a ponta com um Firestore falso ──
function bancoFalso() {
  const docs = new Map();
  const copia = (o) => JSON.parse(JSON.stringify(o));
  return {
    docs,
    getDocuments: (col) => [...docs.entries()].filter(([p]) => p.startsWith(col + "/")).map(([path, obj]) => ({ path, obj: copia(obj) })),
    getDocument: (path) => { if (!docs.has(path)) throw new Error("não existe"); return { path, obj: copia(docs.get(path)) }; },
    updateDocument: (path, dados) => { docs.set(path, { ...(docs.get(path) || {}), ...copia(dados) }); },
    createDocument: (path, dados) => { docs.set(path, copia(dados)); },
    deleteDocument: (path) => { docs.delete(path); },
  };
}

test("simulação: grupos → mata-mata montado sozinho → final única → campeão, sem atrapalhar o mata-mata Brasil", () => {
  const sim = vm.createContext({ Date, JSON, Math, Object, Number, String, Set, Array });
  vm.runInContext(fs.readFileSync(new URL("../apps-script/futebol.gs", import.meta.url), "utf8"), sim);
  const db = bancoFalso();
  sim.getFirestoreDb = () => db;
  sim.ContentService = { createTextOutput: (t) => ({ setMimeType: () => t }), MimeType: { JSON: "json" } };
  sim.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k === "CHAVE_PAINEL" ? "chave-de-teste" : null) }) };
  const times = [...BR, ...MU];
  times.forEach((nome, i) => db.createDocument(`times/${nome.toLowerCase()}`, { nome, pais: nome.startsWith("BR") ? "Brasil" : "Mundo", divisao: "A", pontos: 100 - i }));
  // um confronto do mata-mata Brasil em andamento com BR1
  db.createDocument("matamata/brasil-2-0", { torneio: "brasil", fase: "Final", slot: 0, time1: "BR1", time2: "BR9", pernas1: 0, pernas2: 0, vencedor: "" });
  vm.runInContext("gerarCopas(getFirestoreDb(), { brasil: " + JSON.stringify(BR) + ", mundo: " + JSON.stringify(MU) + " })", sim);

  // Cada "jogo real": o time faz gols = número dele (BR1 faz 1, BR12 faz 12…): os de número alto vencem.
  const gols = (t) => Number(t.slice(2));
  const jogar = (t) => sim.doPost({ postData: { contents: JSON.stringify({ chave: "chave-de-teste", conteudo: `Título: ${t} - Fulano | Partida finalizada: ${gols(t)} - 0` }) } });
  const daCopa = (c) => db.getDocuments("matamata").map((d) => d.obj).filter((o) => o.torneio === c);
  for (let rodada = 0; rodada < 6; rodada++) times.forEach(jogar);

  for (const copa of ["libertadores", "sulamericana"]) {
    const grupos = daCopa(copa).filter((o) => o.fase === "Grupos");
    assert.ok(grupos.every((j) => j.jogou1 && j.jogou2), copa);
    assert.equal(daCopa(copa).filter((o) => o.fase === "Quartas").length, 4);
  }
  // mata-mata Brasil: BR1 e BR9 jogaram 6 vezes, mas o confronto só aceita 2 pernas
  const br = db.getDocument("matamata/brasil-2-0").obj;
  assert.equal(br.pernas1, 2); assert.equal(br.vencedor, "BR9");

  for (let rodada = 0; rodada < 6; rodada++) times.forEach(jogar); // quartas (2) + semi (2) + final (1) + sobra
  for (const copa of ["libertadores", "sulamericana"]) {
    const final = daCopa(copa).find((o) => o.fase === "Final");
    assert.equal(final.jogoUnico, true);
    assert.equal(final.pernas1, 1); assert.equal(final.pernas2, 1);
    assert.ok(final.vencedor, copa + " sem campeão");
    assert.equal(final.volta1, null);
  }
  // Libertadores: quem faz mais gols é o 6º de cada país → BR6 ou MU6
  assert.ok(["BR6", "MU6"].includes(daCopa("libertadores").find((o) => o.fase === "Final").vencedor));
  assert.ok(["BR12", "MU12"].includes(daCopa("sulamericana").find((o) => o.fase === "Final").vencedor));
});

test("chave: sem a chave certa, o web app não grava placar nem roda ações", () => {
  const sim = vm.createContext({ Date, JSON, Math, Object, Number, String, Set, Array });
  vm.runInContext(fs.readFileSync(new URL("../apps-script/futebol.gs", import.meta.url), "utf8"), sim);
  let mexeuNoBanco = false;
  sim.getFirestoreDb = () => { mexeuNoBanco = true; return bancoFalso(); };
  sim.ContentService = { createTextOutput: (t) => ({ setMimeType: () => t, texto: t }), MimeType: { JSON: "json" } };
  let chave = null; // sem propriedade: recusa tudo
  sim.PropertiesService = { getScriptProperties: () => ({ getProperty: () => chave }) };
  const placar = (c) => sim.doPost({ postData: { contents: JSON.stringify({ chave: c, conteudo: "Título: A - B | Partida finalizada: 1 - 0" }) }, parameter: {} });
  const acao = (p) => sim.doGet({ parameter: p });

  assert.match(placar("qualquer"), /Chave inválida/);
  chave = "certa";
  assert.match(placar(undefined), /Chave inválida/);
  assert.match(placar("errada"), /Chave inválida/);
  assert.equal(acao({ action: "encerrar" }).texto, "Chave inválida");
  assert.equal(acao({ action: "encerrar", chave: "errada" }).texto, "Chave inválida");
  assert.equal(acao({ action: "gerar", torneio: "brasil" }).texto, "Chave inválida");
  assert.equal(mexeuNoBanco, false);
  // chave no endereço do POST também vale
  const r = sim.doPost({ postData: { contents: JSON.stringify({ conteudo: "sem placar" }) }, parameter: { chave: "certa" } });
  assert.match(r, /ignorada/);
});
