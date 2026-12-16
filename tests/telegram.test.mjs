import { test } from "node:test";
import assert from "node:assert/strict";
import { decodificarDoc } from "../telegram/firestore.js";
import { diaEmBrasilia, qualMensagem, domingoEmBrasilia, horarioPrevisto, aindaVale } from "../telegram/enviar.mjs";
import { avisoVencimentos, LINK, pendentesDe, criticas, mensagemOntem, mensagemHoje, mensagemSemana, mensagemFutebol } from "../telegram/mensagens.js";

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

const st = {
  owners: ["Diego", "Beatriz"],
  tasks: {
    Diego: [{ id: "agua", nome: "Beber água", dano: 30, criadoEm: "2026-11-01" },
            { id: "acad", nome: "Academia", dano: 80, criadoEm: "2026-11-01" }],
    Beatriz: [{ id: "ler", nome: "Ler <10> páginas", criadoEm: "2026-11-01" }],
    Dois: [{ id: "louca", nome: "Lavar louça", criadoEm: "2026-11-01" },
           { id: "colchao", nome: "Virar colchão", criadoEm: "2026-09-01", repete: { tipo: "intervalo", cada: 3, unidade: "mes" } }],
  },
  log: {
    "2026-12-01": { Diego: { agua: true } },
    "2026-12-04": { Diego: { acad: true }, Dois: { louca: { por: "Beatriz" } } },
    "2026-12-05": { Beatriz: { ler: true } },
  },
  boss: { current: { vidaAtual: 400, vidaMaxima: 1000 } },
};

test("pendentes e críticas do Diego hoje", () => {
  const p = pendentesDe(st, "Diego", "2026-12-05");
  // colchão nunca feito: vence em criadoEm (09-01) → 95 dias de atraso; acad e louça empatam em 1 → dano 80 antes de 30
  assert.deepEqual(p.map((x) => [x.task.id, x.dias]), [["colchao", 95], ["agua", 4], ["acad", 1], ["louca", 1]]);
});

test("criticas: até 3 com 2+ dias; sem nenhuma, a de maior dano", () => {
  assert.deepEqual(criticas(pendentesDe(st, "Diego", "2026-12-05")).map((x) => x.task.id), ["colchao", "agua"]);
  const so = [{ task: { id: "a", dano: 30 }, dias: 1 }, { task: { id: "b", dano: 80 }, dias: 1 }];
  assert.deepEqual(criticas(so.sort((x, y) => y.task.dano - x.task.dano)).map((x) => x.task.id), ["b"]);
});

test("dos dois: feita por um some para os dois; pendente aparece para os dois", () => {
  assert.ok(!pendentesDe(st, "Beatriz", "2026-12-04").some((x) => x.task.id === "louca"));
  assert.ok(pendentesDe(st, "Beatriz", "2026-12-05").some((x) => x.task.id === "louca"));
  assert.ok(!pendentesDe(st, "Beatriz", "2026-12-05").some((x) => x.task.id === "agua"));
});

test("mensagemHoje: críticas, escapa HTML e traz o link", () => {
  const m = mensagemHoje(st, "Beatriz", "2026-12-05");
  assert.match(m, /Lavar louça/);
  assert.doesNotMatch(m, /Ler <10>/);
  assert.match(mensagemOntem(st, "Beatriz", "2026-12-05"), /Ler &lt;10&gt; páginas/);
  assert.ok(m.includes(LINK));
});

test("mensagemOntem sem pendências dá parabéns (intervalo atrasado não conta)", () => {
  const tudo = { ...st, log: { ...st.log, "2026-12-04": { ...st.log["2026-12-04"], Diego: { acad: true, agua: true } } } };
  assert.match(mensagemOntem(tudo, "Diego", "2026-12-05"), /fez tudo/);
  assert.doesNotMatch(mensagemOntem(st, "Diego", "2026-12-05"), /colchão/);
});

test("mensagemSemana traz porcentagem e boss", () => {
  const m = mensagemSemana(st, "Diego", "2026-12-05");
  assert.match(m, /\d+%/);
  assert.match(m, /400\s*\/\s*1000/);
});

test("mensagemFutebol divide acima de 4096", () => {
  const times = Array.from({ length: 300 }, (_, i) => ({ nome: `Time ${"x".repeat(30)} ${i}`, slug: `t${i}`,
    pais: i % 2 ? "Brasil" : "Mundo", divisao: "ABCDE"[Math.floor(i / 2) % 5], pontos: i, jogos: 10, vitorias: 1, empates: 1, derrotas: 1,
    golsMarcados: i, golsSofridos: 5, tendencia: "sobe", posicaoAnterior: 3, posicaoAtual: 1 }));
  const partes = mensagemFutebol(times);
  assert.ok(partes.length > 1);
  assert.ok(partes.every((p) => p.length <= 4096));
  assert.match(partes.join("\n"), /Brasil A/);
});

test("diaEmBrasilia: 01:00 UTC ainda é o dia anterior", () => {
  assert.equal(diaEmBrasilia(new Date("2026-12-06T01:20:00Z")), "2026-12-05");
  assert.equal(diaEmBrasilia(new Date("2026-12-05T15:00:00Z")), "2026-12-05");
  assert.equal(domingoEmBrasilia(new Date("2026-12-07T01:20:00Z")), true); // dom 06/12 22:20 BRT
  assert.equal(domingoEmBrasilia(new Date("2026-12-06T01:20:00Z")), false); // sáb 05/12
});

test("qualMensagem pelo cron, mesmo atrasado, e pela escolha manual", () => {
  assert.equal(qualMensagem("7 15 * * *"), "ontem");
  assert.equal(qualMensagem("7 1 * * *"), "hoje");
  assert.equal(qualMensagem("7 13 * * 0,1,4"), "futebol");
  assert.equal(qualMensagem("", "semana"), "semana");
  assert.throws(() => qualMensagem("", ""));
});

// ── atraso do GitHub ──
test("horarioPrevisto: o último horário do agendamento antes de agora", () => {
  // "hoje" de sáb 05/12 (22:07 BRT = 01:07 UTC de dom) rodando dom 08:42 UTC
  assert.equal(horarioPrevisto("7 1 * * *", new Date("2026-12-06T08:42:00Z")).toISOString(), "2026-12-06T01:07:00.000Z");
  // "ontem" (15:07 UTC) rodando 22:15 UTC do mesmo dia
  assert.equal(horarioPrevisto("7 15 * * *", new Date("2026-12-05T22:15:00Z")).toISOString(), "2026-12-05T15:07:00.000Z");
  // futebol dom/seg/qui: rodando terça 02:00 UTC → segunda 13:07
  assert.equal(horarioPrevisto("7 13 * * 0,1,4", new Date("2026-12-08T02:00:00Z")).toISOString(), "2026-12-07T13:07:00.000Z");
  // exatamente no horário
  assert.equal(horarioPrevisto("7 15 * * *", new Date("2026-12-05T15:07:00Z")).toISOString(), "2026-12-05T15:07:00.000Z");
});

test("aindaVale: só manda se ainda for o mesmo dia (Brasília) do horário previsto", () => {
  assert.equal(aindaVale("7 1 * * *", new Date("2026-12-06T01:40:00Z")), true);   // 22:40 do sábado
  assert.equal(aindaVale("7 1 * * *", new Date("2026-12-06T02:59:00Z")), true);   // 23:59 do sábado
  assert.equal(aindaVale("7 1 * * *", new Date("2026-12-06T03:01:00Z")), false);  // 00:01 de domingo
  assert.equal(aindaVale("7 1 * * *", new Date("2026-12-06T08:42:00Z")), false);  // 05:42 de domingo
  assert.equal(aindaVale("7 15 * * *", new Date("2026-12-05T22:15:00Z")), true);  // 19:15, mesmo dia
  assert.equal(aindaVale("7 13 * * 0,1,4", new Date("2026-12-06T21:15:00Z")), true);
  assert.equal(aindaVale(undefined, new Date()), true); // envio manual sempre vale
});

// ── correções da revisão ──
const semanal = {
  owners: ["Diego", "Beatriz"],
  tasks: {
    Diego: [{ id: "lixo", nome: "Tirar lixo", criadoEm: "2026-11-01", repete: { tipo: "semana", dias: [1] } }], // segunda
    Beatriz: [], Dois: [],
  },
  log: { "2026-11-30": { Diego: { lixo: true } } }, // segunda 30/11 feita
};

test("semanal em dia não aparece como parada nem crítica", () => {
  assert.doesNotMatch(mensagemHoje(semanal, "Diego", "2026-12-05"), /Tirar lixo/); // sábado
  const seg = pendentesDe(semanal, "Diego", "2026-12-07");                          // segunda, ainda não feita
  assert.deepEqual(seg.map((x) => x.dias), [1]);
  assert.doesNotMatch(mensagemHoje(semanal, "Diego", "2026-12-07"), /sem fazer/);
  assert.deepEqual(pendentesDe(semanal, "Diego", "2026-12-14").map((x) => x.dias), [2]); // faltou 07/12 e 14/12
});

test("tarefa pendente não se repete em 'Há dias sem fazer'", () => {
  const muitas = {
    owners: ["Diego"], log: {},
    tasks: { Diego: ["a", "b", "c", "d", "e"].map((id) => ({ id, nome: `Diária ${id}`, criadoEm: "2026-11-25" })), Dois: [] },
  };
  const m = mensagemHoje(muitas, "Diego", "2026-12-05");
  for (const id of ["a", "b", "c", "d", "e"]) assert.equal(m.split(`Diária ${id}`).length - 1, 1, `Diária ${id} repetida`);
});

test("avisoVencimentos: linha extra 14 dias antes, vazio fora disso", () => {
  const lista = [{ nome: "Token <GitHub>", vence: "2027-03-07", como: "Trocar nos cronjobs" }];
  assert.equal(avisoVencimentos(lista, "2027-02-20"), "");
  assert.equal(avisoVencimentos(lista, "2027-02-21"), "⚠️ <b>Token &lt;GitHub&gt; vence em 14 dias</b>\nTrocar nos cronjobs");
  assert.match(avisoVencimentos(lista, "2027-03-09"), /venceu há 2 dias/);
});

test("entrar: com FIREBASE_EMAIL/SENHA usa a conta da casa; sem eles, o anônimo de antes", async () => {
  const { entrar } = await import("../telegram/firestore.js");
  const original = globalThis.fetch;
  const pedidos = [];
  globalThis.fetch = async (url, opcoes) => {
    pedidos.push({ url, corpo: JSON.parse(opcoes.body || "{}") });
    return { ok: true, status: 200, json: async () => ({ idToken: "tok" }) };
  };
  try {
    const casa = await entrar({ FIREBASE_EMAIL: "casa@exemplo.com", FIREBASE_SENHA: "s" });
    assert.equal(casa.idToken, "tok");
    assert.match(pedidos[0].url, /signInWithPassword/);
    assert.equal(pedidos[0].corpo.email, "casa@exemplo.com");
    await casa.apagar();
    assert.equal(pedidos.length, 1); // conta da casa não é apagada
    await entrar({});
    assert.match(pedidos[1].url, /signUp/);
  } finally {
    globalThis.fetch = original;
  }
});
