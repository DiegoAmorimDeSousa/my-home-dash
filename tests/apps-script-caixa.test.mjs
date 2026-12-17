// Caixa de entrada (apps-script/caixa.gs) rodada no Node com planilha e
// Firestore de mentira.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const codigo = fs.readFileSync(new URL("../apps-script/caixa.gs", import.meta.url), "utf8");
const json = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

function novoContexto() {
  const ctx = vm.createContext({ Logger: { log() {} } });
  vm.runInContext(codigo, ctx);
  return ctx;
}

test("lê valor em vários formatos", () => {
  const ctx = novoContexto();
  const v = (x) => vm.runInContext("caixaLerValor", ctx)(x);
  assert.equal(v(119.4), 119.4);
  assert.equal(v("119,40"), 119.4);
  assert.equal(v("1.074,78"), 1074.78);
  assert.equal(v("R$ 38"), 38);
  assert.ok(Number.isNaN(v("abc")));
  assert.ok(Number.isNaN(v("")));
});

test("lê data em AAAA-MM-DD e DD/MM/AAAA, recusa data que não existe", () => {
  const ctx = novoContexto();
  const d = (x) => json(vm.runInContext("caixaLerData", ctx)(x));
  assert.deepEqual(d("2026-12-16"), [2026, 12, 16]);
  assert.deepEqual(d("16/12/2026"), [2026, 12, 16]);
  assert.equal(d("2026-02-30"), null);
  assert.equal(d("ontem"), null);
});

test("método e dono usam as mesmas chaves do painel", () => {
  const ctx = novoContexto();
  const m = vm.runInContext("caixaLerMetodo", ctx);
  const dono = vm.runInContext("caixaLerDono", ctx);
  assert.equal(m("Débito"), "debito");
  assert.equal(m("crédito"), "credito");
  assert.equal(m("cartão da mãe"), "cartao_mae");
  assert.equal(m("cartao_mae"), "cartao_mae");
  assert.equal(m("Pix"), "pix");
  assert.equal(m("v.a"), "V.A");
  assert.equal(m("V.A"), "V.A");
  assert.equal(m("vale refeição"), "V.R");
  assert.equal(m("Swile"), "Swile");
  assert.equal(m(""), "indefinido");
  assert.equal(dono("bia"), "Beatriz");
  assert.equal(dono("diego"), "Diego");
  assert.equal(dono("Yuri"), null);
});

test("monta o gasto no formato do Inserir gastos do painel", () => {
  const ctx = novoContexto();
  const r = vm.runInContext(`caixaMontarGasto({ data: "2026-12-16", descricao: " Gasolina ", valor: "150", categoria: "", metodo: "cartão da mãe", dono: "Diego" }, new Date(0))`, ctx);
  assert.equal(r.erro, undefined);
  const g = r.dados;
  assert.equal(g.descricao, "Gasolina");
  assert.equal(g.valor, 150);
  assert.equal(g.categoria, "Outros");
  assert.equal(g.metodo, "cartao_mae");
  assert.equal(g.parcela, null);
  assert.equal(g.origem.app, "claude");
  assert.equal(`${g.data.getFullYear()}-${g.data.getMonth() + 1}-${g.data.getDate()} ${g.data.getHours()}h`, "2026-12-16 12h");
});

test("gasto com campo faltando vira erro, não vai pro banco", () => {
  const ctx = novoContexto();
  const erro = (o) => vm.runInContext("caixaMontarGasto", ctx)(o, new Date()).erro;
  const base = { data: "2026-12-16", descricao: "X", valor: 10, metodo: "debito", dono: "Diego" };
  assert.match(erro({ ...base, data: "" }), /data/);
  assert.match(erro({ ...base, descricao: " " }), /descrição/);
  assert.match(erro({ ...base, valor: 0 }), /valor/);
  assert.match(erro({ ...base, dono: "" }), /dono/);
});

test("tarefa acha a lista pelo nome, sem ligar pra acento e maiúscula", () => {
  const ctx = novoContexto();
  const montar = vm.runInContext("caixaMontarTarefa", ctx);
  const listas = [{ id: "L1", nome: "Manutenção" }, { id: "L2", nome: "Compras" }];
  const ok = json(montar({ lista: "manutencao", titulo: "Arrumar a porta da sala", comodo: "Sala", urgencia: "Logo" }, listas, null));
  assert.equal(ok.dados.listaId, "L1");
  assert.equal(ok.dados.urgencia, "logo");
  assert.equal(ok.dados.feito, false);
  assert.equal(ok.dados.paiId, null);
  assert.deepEqual(ok.dados.gastos, []);
  assert.match(montar({ lista: "Jardim", titulo: "X" }, listas, null).erro, /Manutenção, Compras/);
  assert.match(montar({ lista: "Compras", titulo: "X", urgencia: "agora" }, listas, null).erro, /urgência/);
  assert.equal(json(montar({ lista: "Compras", titulo: "X", urgencia: "quando der" }, listas, null)).dados.urgencia, "quando_der");
});

// ── ponta a ponta com planilha e banco de mentira ──
function simular({ gastos = [], tarefas = [], listas = [] }) {
  const ctx = novoContexto();
  const banco = new Map();
  listas.forEach((l) => banco.set(`listas/${l.id}`, { nome: l.nome, ordem: l.ordem || 0 }));
  ctx.getFirestoreDb = () => ({
    createDocument(path, dados) {
      if (banco.has(path)) throw new Error("ALREADY_EXISTS: Document already exists");
      banco.set(path, dados);
    },
    getDocuments(colecao) {
      return [...banco].filter(([p]) => p.startsWith(colecao + "/")).map(([p, o]) => ({ path: p, obj: o }));
    },
  });
  const abas = {};
  const criarAba = (nome, linhas) => {
    const dados = linhas.map((l) => [...l]);
    abas[nome] = {
      dados,
      getLastRow: () => dados.length,
      getRange(linha, col, nl = 1, nc = 1) {
        return {
          getValues: () => dados.slice(linha - 1, linha - 1 + nl).map((r) => Array.from({ length: nc }, (_, j) => r[col - 1 + j] ?? "")),
          setValues: (v) => v.forEach((r, i) => r.forEach((x, j) => { while (dados.length < linha + i) dados.push([]); dados[linha - 1 + i][col - 1 + j] = x; })),
          setValue: (x) => { while (dados.length < linha) dados.push([]); dados[linha - 1][col - 1] = x; },
        };
      },
      clearContents() { dados.length = 0; },
    };
    return abas[nome];
  };
  const colG = vm.runInContext("CAIXA_COL_GASTOS", ctx);
  const colT = vm.runInContext("CAIXA_COL_TAREFAS", ctx);
  criarAba("Gastos", [colG, ...gastos.map((g) => colG.map((c) => g[c] ?? ""))]);
  criarAba("Tarefas", [colT, ...tarefas.map((t) => colT.map((c) => t[c] ?? ""))]);
  ctx.SpreadsheetApp = { openById: () => ({
    getSheetByName: (n) => abas[n] || null,
    insertSheet: (n) => criarAba(n, []),
    getSpreadsheetTimeZone: () => "America/Sao_Paulo",
  }) };
  ctx.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k === "CAIXA_PLANILHA_ID" ? "planilha" : null) }) };
  ctx.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  ctx.Utilities = { formatDate: (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` };
  return { ctx, banco, abas, rodar: () => vm.runInContext("processarCaixa()", ctx) };
}

test("processarCaixa lança gastos e tarefas, marca a linha e não duplica ao rodar de novo", () => {
  const { banco, abas, rodar } = simular({
    gastos: [
      { id: "g1", data: "2026-12-16", descricao: "McDonald's", valor: 119.4, categoria: "Lanche", metodo: "debito", dono: "Diego" },
      { id: "g2", data: "2026-12-16", descricao: "Sem valor", valor: "", metodo: "debito", dono: "Diego" },
    ],
    tarefas: [{ id: "t1", lista: "Manutenção", titulo: "Arrumar a porta da sala", comodo: "Sala" }],
    listas: [{ id: "L1", nome: "Manutenção" }],
  });
  rodar();
  assert.equal(banco.get("transacoes/caixa-g1").valor, 119.4);
  assert.equal(banco.has("transacoes/caixa-g2"), false);
  assert.equal(banco.get("itens/caixa-t1").listaId, "L1");
  const status = (aba, n) => abas[aba].dados[n][7 - (aba === "Tarefas" ? 1 : 0)];
  assert.equal(status("Gastos", 1), "lançado");
  assert.equal(status("Gastos", 2), "erro");
  assert.equal(status("Tarefas", 1), "lançado");
  assert.equal(abas["Referência"].dados[1][0], "Manutenção");

  // Linha com erro corrigida e status limpo volta a ser lida; as lançadas não.
  abas.Gastos.dados[2][3] = "38,00";
  abas.Gastos.dados[2][7] = "";
  const antes = banco.size;
  rodar();
  assert.equal(banco.size, antes + 1);
  assert.equal(banco.get("transacoes/caixa-g2").valor, 38);
});

test("se o documento já existe (linha lida duas vezes), marca lançado sem duplicar", () => {
  const { banco, abas, rodar } = simular({
    gastos: [{ id: "g1", data: "2026-12-16", descricao: "Cabelo", valor: 35, metodo: "debito", dono: "Diego" }],
  });
  banco.set("transacoes/caixa-g1", { valor: 35 });
  rodar();
  assert.equal(abas.Gastos.dados[1][7], "lançado");
  assert.match(abas.Gastos.dados[1][8], /já estava/);
  assert.equal([...banco.keys()].filter((k) => k.startsWith("transacoes/")).length, 1);
});
