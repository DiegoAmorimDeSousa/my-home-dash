// ==========================================
// CAIXA DE ENTRADA — gastos e tarefas da casa que chegam pelo chat.
//
// Como funciona: o Claude escreve linhas na planilha "my-home-dash · Caixa de
// entrada" (abas Gastos e Tarefas) pelo Google Sheets do Diego. A cada 5
// minutos, processarCaixa() lê as linhas com status vazio, confere cada uma e
// grava no Firestore com o mesmo service account do futebol (getFirestoreDb,
// em futebol.gs). Não existe endereço público nem senha nova: só quem edita a
// planilha (o Diego e o Claude por ele) consegue lançar.
//
// Fica no MESMO projeto do futebol.gs (Extensões > Apps Script na TABELONA).
// Precisa de uma propriedade do script: CAIXA_PLANILHA_ID = o id da planilha.
// Instalação: rode instalarCaixa() uma vez (▶). Ela cria o gatilho de 5 min
// e preenche a aba Referência com as listas da Casa.
// ==========================================
const CAIXA_ABA_GASTOS = "Gastos";
const CAIXA_ABA_TAREFAS = "Tarefas";
const CAIXA_ABA_REFERENCIA = "Referência";
const CAIXA_DONOS = ["Diego", "Beatriz"];
const CAIXA_URGENCIAS = ["urgente", "logo", "quando_der"];
const CAIXA_ORIGEM = { app: "claude", titulo: "Lançado pelo Claude (chat)" };

// Colunas (a primeira linha de cada aba é o cabeçalho).
// Gastos:  id | data | descricao | valor | categoria | metodo | dono | status | mensagem | lancadoEm
// Tarefas: id | lista | titulo | comodo | urgencia | descricao | status | mensagem | lancadoEm
const CAIXA_COL_GASTOS = ["id", "data", "descricao", "valor", "categoria", "metodo", "dono", "status", "mensagem", "lancadoEm"];
const CAIXA_COL_TAREFAS = ["id", "lista", "titulo", "comodo", "urgencia", "descricao", "status", "mensagem", "lancadoEm"];

function caixaSemAcento(s) {
  return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

// id da linha → id do documento no Firestore. Fixo por linha: se a mesma
// linha for lida duas vezes, o segundo create falha e nada duplica.
function caixaIdDoc(prefixo, id) {
  const limpo = String(id || "").trim().replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");
  return limpo ? `${prefixo}-${limpo}` : "";
}

// "2026-12-16", "16/12/2026" ou uma data da planilha → [ano, mês, dia]
function caixaLerData(valor, fusoData) {
  if (valor instanceof Date && !isNaN(valor)) {
    const p = fusoData ? fusoData(valor) : [valor.getFullYear(), valor.getMonth() + 1, valor.getDate()];
    return p;
  }
  const s = String(valor == null ? "" : valor).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return caixaDataValida(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return caixaDataValida(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
}

function caixaDataValida(a, m, d) {
  const dt = new Date(a, m - 1, d);
  return dt.getFullYear() === a && dt.getMonth() === m - 1 && dt.getDate() === d ? [a, m, d] : null;
}

// 119.4, "119,40", "1.074,78", "R$ 38" → número com 2 casas
function caixaLerValor(valor) {
  if (typeof valor === "number") return Number.isFinite(valor) ? Math.round(valor * 100) / 100 : NaN;
  let s = String(valor == null ? "" : valor).replace(/R\$|\s/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Math.round(Number(s) * 100) / 100;
}

// Mesmas chaves que o painel usa (painel/financas/colar.js, ALIAS_METODO).
function caixaLerMetodo(valor) {
  const n = caixaSemAcento(valor).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  if (!n) return "indefinido";
  const apelidos = {
    debito: "debito", deb: "debito",
    credito: "credito", cred: "credito", cartao: "credito",
    cartao_mae: "cartao_mae", cartao_da_mae: "cartao_mae", mae: "cartao_mae",
    v_a: "V.A", va: "V.A", vale_alimentacao: "V.A",
    v_r: "V.R", vr: "V.R", vale_refeicao: "V.R",
    pix: "pix", dinheiro: "dinheiro",
  };
  return apelidos[n] || String(valor).trim();
}

function caixaLerDono(valor) {
  const n = caixaSemAcento(valor);
  if (n === "bia") return "Beatriz";
  return CAIXA_DONOS.find((d) => caixaSemAcento(d) === n) || null;
}

// Linha da aba Gastos (objeto com as colunas) → { dados } ou { erro }.
function caixaMontarGasto(linha, agora, fusoData) {
  const data = caixaLerData(linha.data, fusoData);
  if (!data) return { erro: "data inválida (use AAAA-MM-DD)" };
  const descricao = String(linha.descricao || "").trim();
  if (!descricao) return { erro: "falta a descrição" };
  const valor = caixaLerValor(linha.valor);
  if (!(valor > 0)) return { erro: "valor inválido" };
  const dono = caixaLerDono(linha.dono);
  if (!dono) return { erro: `dono deve ser ${CAIXA_DONOS.join(" ou ")}` };
  return {
    dados: {
      data: new Date(data[0], data[1] - 1, data[2], 12, 0, 0),
      descricao,
      valor,
      categoria: String(linha.categoria || "").trim() || "Outros",
      metodo: caixaLerMetodo(linha.metodo),
      dono,
      parcela: null,
      origem: CAIXA_ORIGEM,
      criadoEm: agora,
    },
  };
}

// Linha da aba Tarefas → { dados } ou { erro }. listas: [{ id, nome }]
function caixaMontarTarefa(linha, listas, agora) {
  const titulo = String(linha.titulo || "").trim();
  if (!titulo) return { erro: "falta o título" };
  const nomeLista = caixaSemAcento(linha.lista);
  const lista = listas.find((l) => caixaSemAcento(l.nome) === nomeLista);
  if (!lista) return { erro: `lista não encontrada (há: ${listas.map((l) => l.nome).join(", ") || "nenhuma"})` };
  const u = caixaSemAcento(linha.urgencia).replace(/\s+/g, "_");
  if (u && !CAIXA_URGENCIAS.includes(u)) return { erro: `urgência deve ser ${CAIXA_URGENCIAS.join(", ")} ou vazia` };
  return {
    dados: {
      listaId: lista.id, paiId: null, titulo,
      descricao: String(linha.descricao || "").trim(),
      comodo: String(linha.comodo || "").trim(),
      urgencia: u || null,
      valorEstimado: null, feito: false, feitoEm: null, gastos: [],
      criadoEm: agora,
    },
  };
}

// Linhas cruas da planilha (sem cabeçalho) → objetos, com o número da linha.
function caixaLinhasPendentes(valores, colunas) {
  const iStatus = colunas.indexOf("status");
  return valores
    .map((row, i) => ({ row, numero: i + 2 }))
    .filter(({ row }) => row.some((c) => String(c).trim() !== "") && String(row[iStatus] || "").trim() === "")
    .map(({ row, numero }) => {
      const o = { numero };
      colunas.forEach((c, j) => { o[c] = row[j]; });
      return o;
    });
}

function caixaJaExiste(e) {
  return /ALREADY_EXISTS|already exists|409/i.test(String(e && (e.message || e)));
}

// Grava uma linha: cria o documento com id fixo. Devolve [status, mensagem].
function caixaGravar(db, colecao, prefixo, linha, montado) {
  if (montado.erro) return ["erro", montado.erro];
  const idDoc = caixaIdDoc(prefixo, linha.id);
  if (!idDoc) return ["erro", "falta o id da linha"];
  try {
    db.createDocument(`${colecao}/${idDoc}`, montado.dados);
    return ["lançado", `${colecao}/${idDoc}`];
  } catch (e) {
    if (caixaJaExiste(e)) return ["lançado", `${colecao}/${idDoc} (já estava lá)`];
    return ["erro", String(e && e.message || e).slice(0, 200)];
  }
}

function caixaListas(db) {
  return db.getDocuments("listas")
    .map((d) => ({ id: d.path.split("/").pop(), nome: String(d.obj.nome || ""), ordem: d.obj.ordem || 0 }))
    .sort((a, b) => a.ordem - b.ordem);
}

function caixaPlanilha() {
  const id = PropertiesService.getScriptProperties().getProperty("CAIXA_PLANILHA_ID");
  if (!id) throw new Error("Falta a propriedade CAIXA_PLANILHA_ID nas Propriedades do Script.");
  return SpreadsheetApp.openById(id);
}

function caixaFusoData(ss) {
  const fuso = ss.getSpreadsheetTimeZone();
  return (d) => Utilities.formatDate(d, fuso, "yyyy-M-d").split("-").map(Number);
}

function caixaProcessarAba(aba, colunas, montar, db, colecao, prefixo) {
  if (!aba) return 0;
  const ultima = aba.getLastRow();
  if (ultima < 2) return 0;
  const valores = aba.getRange(2, 1, ultima - 1, colunas.length).getValues();
  const pendentes = caixaLinhasPendentes(valores, colunas);
  const iStatus = colunas.indexOf("status");
  pendentes.forEach((linha) => {
    const [status, mensagem] = caixaGravar(db, colecao, prefixo, linha, montar(linha));
    aba.getRange(linha.numero, iStatus + 1, 1, 3).setValues([[status, mensagem, new Date()]]);
  });
  return pendentes.length;
}

// Gatilho de 5 em 5 minutos.
function processarCaixa() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(1000)) return;
  try {
    const ss = caixaPlanilha();
    const db = getFirestoreDb();
    const agora = new Date();
    const fusoData = caixaFusoData(ss);
    let listas = null;
    const n1 = caixaProcessarAba(ss.getSheetByName(CAIXA_ABA_GASTOS), CAIXA_COL_GASTOS,
      (l) => caixaMontarGasto(l, agora, fusoData), db, "transacoes", "caixa");
    const n2 = caixaProcessarAba(ss.getSheetByName(CAIXA_ABA_TAREFAS), CAIXA_COL_TAREFAS,
      (l) => caixaMontarTarefa(l, listas || (listas = caixaListas(db)), agora), db, "itens", "caixa");
    if (n2 > 0) atualizarReferenciaCaixa();
    if (n1 + n2 > 0) Logger.log(`Caixa: ${n1} gasto(s), ${n2} tarefa(s) processados.`);
  } finally {
    trava.releaseLock();
  }
}

// Escreve na aba Referência as listas da Casa e os cômodos em uso, pro Claude
// saber em que lista pôr cada tarefa.
function atualizarReferenciaCaixa() {
  const ss = caixaPlanilha();
  const db = getFirestoreDb();
  const listas = caixaListas(db);
  const itens = db.getDocuments("itens").map((d) => d.obj);
  const linhas = [["lista", "abertas", "cômodos em uso"]];
  listas.forEach((l) => {
    const daLista = itens.filter((i) => i.listaId === l.id && !i.paiId);
    const comodos = [...new Set(daLista.map((i) => String(i.comodo || "").trim()).filter(Boolean))].sort();
    linhas.push([l.nome, daLista.filter((i) => !i.feito).length, comodos.join(", ")]);
  });
  let aba = ss.getSheetByName(CAIXA_ABA_REFERENCIA);
  if (!aba) aba = ss.insertSheet(CAIXA_ABA_REFERENCIA);
  aba.clearContents();
  aba.getRange(1, 1, linhas.length, 3).setValues(linhas);
  aba.getRange(linhas.length + 2, 1).setValue(`Atualizado em ${Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), "dd/MM/yyyy HH:mm")}`);
}

// Roda UMA vez (▶): confere a planilha, preenche a Referência e cria o
// gatilho de 5 minutos (apaga o antigo, se houver, pra não duplicar).
function instalarCaixa() {
  const ss = caixaPlanilha();
  [CAIXA_ABA_GASTOS, CAIXA_ABA_TAREFAS].forEach((nome) => {
    if (!ss.getSheetByName(nome)) throw new Error(`A planilha não tem a aba ${nome}.`);
  });
  atualizarReferenciaCaixa();
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "processarCaixa")
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("processarCaixa").timeBased().everyMinutes(5).create();
  Logger.log("Caixa instalada: gatilho de 5 minutos criado e aba Referência preenchida.");
}
