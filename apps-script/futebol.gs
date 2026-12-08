// ==========================================
// CONFIGURAÇÃO — mesmo padrão do financeiro:
// cole o .json do service account inteiro numa propriedade só.
// (pode reaproveitar o MESMO service account já criado pro financeiro,
// já que é o mesmo projeto Firebase — não precisa gerar um novo)
// ==========================================
const FUTEBOL_COLECAO_TIMES = "times";
const FUTEBOL_COLECAO_MATAMATA = "matamata";
const FUTEBOL_COLECAO_TEMPORADAS = "temporadas";

const LIMITE_DIVISAO = 30;      // máximo de times por divisão (o dashboard usa o mesmo número)
const PROMOVE_REBAIXA = 6;      // quantos sobem / descem entre divisões vizinhas
const MAX_CHAVEAMENTO = 128;    // maior chaveamento suportado
const TORNEIOS = { brasil: "Brasil", mundo: "Mundo", geral: null }; // null = todos os times

function getFirestoreDb() {
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty("FIREBASE_SA_JSON");
  if (!raw) throw new Error("Falta a propriedade FIREBASE_SA_JSON nas Propriedades do Script.");
  const sa = JSON.parse(raw);
  return FirestoreApp.getFirestore(sa.client_email, sa.private_key, sa.project_id);
}

function slugify(nome) {
  return nome
    .toString()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // remove acentos
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function criarResposta(status, msg) {
  return ContentService.createTextOutput(JSON.stringify({ result: status, message: msg }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==========================================
// RECEBE O RESULTADO REAL (Sofascore) — mesma extração de texto de sempre
// ==========================================
function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const texto = data.conteudo || "";
    if (!texto) return criarResposta("Erro", "Sem conteúdo");

    const matchTimes = texto.match(/Título: (.*?) - (.*?) \|/);
    const matchGols = texto.match(/finalizada: (\d+) - (\d+)/);
    if (!matchTimes || !matchGols) {
      return criarResposta("Success", "Notificação sem placar reconhecido — ignorada");
    }

    const timeA = matchTimes[1].trim();
    const timeB = matchTimes[2].trim();
    const golsA = parseInt(matchGols[1]);
    const golsB = parseInt(matchGols[2]);

    const db = getFirestoreDb();

    const divA = processarResultadoTime(db, timeA, golsA, golsB);
    const divB = processarResultadoTime(db, timeB, golsB, golsA);

    // Recalcula ranking só das divisões que realmente mudaram
    const divisoesAfetadas = new Set();
    if (divA) divisoesAfetadas.add(divA.pais + "|" + divA.divisao);
    if (divB) divisoesAfetadas.add(divB.pais + "|" + divB.divisao);
    divisoesAfetadas.forEach((chave) => {
      const [pais, divisao] = chave.split("|");
      recalcularRanking(db, pais, divisao);
    });

    processarMataMata(db, timeA, golsA);
    processarMataMata(db, timeB, golsB);

    return criarResposta("Success", "Atualizado: " + timeA + " " + golsA + " x " + golsB + " " + timeB);
  } catch (err) {
    return criarResposta("Error", err.message);
  }
}

// Atualiza as estatísticas de UM time (se ele estiver cadastrado). Retorna
// {pais, divisao} do time pra sabermos qual ranking recalcular, ou null se
// o time não estiver cadastrado (notificação de time que não acompanhamos).
function processarResultadoTime(db, nome, golsFeitos, golsSofridos) {
  const id = slugify(nome);
  let doc;
  try {
    doc = db.getDocument(`${FUTEBOL_COLECAO_TIMES}/${id}`);
  } catch (e) {
    return null; // time não cadastrado — ignora silenciosamente
  }

  const t = doc.obj;
  const jogos = (t.jogos || 0) + 1;
  let vitorias = t.vitorias || 0, empates = t.empates || 0, derrotas = t.derrotas || 0;
  if (golsFeitos > golsSofridos) vitorias++;
  else if (golsFeitos === golsSofridos) empates++;
  else derrotas++;

  const golsMarcados = (t.golsMarcados || 0) + golsFeitos;
  const golsSofridosTotal = (t.golsSofridos || 0) + golsSofridos;
  const pontos = vitorias * 3 + empates;
  const saldoGols = golsMarcados - golsSofridosTotal;
  const aproveitamento = jogos > 0 ? Number(((pontos / (jogos * 3)) * 100).toFixed(1)) : 0;

  db.updateDocument(
    `${FUTEBOL_COLECAO_TIMES}/${id}`,
    {
      jogos, vitorias, empates, derrotas,
      golsMarcados, golsSofridos: golsSofridosTotal,
      pontos, saldoGols, aproveitamento,
      ultimoPlacar: `${golsFeitos} - ${golsSofridos}`,
      atualizadoEm: new Date(),
    },
    ["jogos", "vitorias", "empates", "derrotas", "golsMarcados", "golsSofridos", "pontos", "saldoGols", "aproveitamento", "ultimoPlacar", "atualizadoEm"]
  );

  return { pais: t.pais, divisao: t.divisao };
}

// Reordena todos os times de uma divisão por pontos/saldo/gols, e grava
// posição atual + anterior + tendência em cada um.
function recalcularRanking(db, pais, divisao) {
  const todos = db.getDocuments(FUTEBOL_COLECAO_TIMES);
  const doGrupo = todos.filter((d) => d.obj.pais === pais && d.obj.divisao === divisao);

  doGrupo.sort((a, b) => {
    const ta = a.obj, tb = b.obj;
    if ((tb.pontos || 0) !== (ta.pontos || 0)) return (tb.pontos || 0) - (ta.pontos || 0);
    if ((tb.saldoGols || 0) !== (ta.saldoGols || 0)) return (tb.saldoGols || 0) - (ta.saldoGols || 0);
    return (tb.golsMarcados || 0) - (ta.golsMarcados || 0);
  });

  doGrupo.forEach((d, index) => {
    const posAtualAntiga = d.obj.posicaoAtual || index + 1;
    const posNova = index + 1;
    let tendencia = "igual";
    if (posAtualAntiga > posNova) tendencia = "sobe";
    else if (posAtualAntiga < posNova) tendencia = "desce";

    db.updateDocument(
      d.path,
      { posicaoAnterior: posAtualAntiga, posicaoAtual: posNova, tendencia },
      ["posicaoAnterior", "posicaoAtual", "tendencia"]
    );
  });
}

// ==========================================
// MATA-MATA — três chaveamentos independentes: "brasil", "mundo" e "geral".
// Cada time acumula ida/volta de forma independente EM CADA chaveamento em
// que estiver, contando só os PRÓXIMOS jogos reais dele a partir do momento
// que entra no confronto. Um 3º jogo (com as 2 pernas já registradas) é
// ignorado. Documentos antigos, sem o campo "torneio", são do "brasil".
// ==========================================
function torneioDe(m) {
  return m.torneio || "brasil";
}

function processarMataMata(db, nome, gols) {
  const confrontos = db.getDocuments(FUTEBOL_COLECAO_MATAMATA);

  const jaTratados = {};
  confrontos.forEach((c) => {
    const m = c.obj;
    if (m.vencedor) return; // já resolvido (ou BYE)
    const aguardando =
      (m.time1 === nome && (m.pernas1 || 0) < 2) || (m.time2 === nome && (m.pernas2 || 0) < 2);
    if (!aguardando) return;
    const t = torneioDe(m);
    if (jaTratados[t]) return; // no máximo um confronto ativo por chaveamento
    jaTratados[t] = true;
    registrarPerna(db, c, nome, gols);
  });
}

function registrarPerna(db, confronto, nome, gols) {
  const m = confronto.obj;
  const ehTime1 = m.time1 === nome;
  const pernaAtual = ehTime1 ? (m.pernas1 || 0) : (m.pernas2 || 0);
  const campoGols = pernaAtual === 0
    ? (ehTime1 ? "ida1" : "ida2")
    : (ehTime1 ? "volta1" : "volta2");
  const campoPernas = ehTime1 ? "pernas1" : "pernas2";

  const atualizacao = {};
  atualizacao[campoGols] = gols;
  atualizacao[campoPernas] = pernaAtual + 1;
  db.updateDocument(confronto.path, atualizacao, Object.keys(atualizacao));

  const pernas1Depois = ehTime1 ? pernaAtual + 1 : (m.pernas1 || 0);
  const pernas2Depois = !ehTime1 ? pernaAtual + 1 : (m.pernas2 || 0);
  if (pernas1Depois === 2 && pernas2Depois === 2) {
    fecharConfronto(db, confronto.path);
  }
}

function fecharConfronto(db, path) {
  // Relê o documento (garantia de ter os dois lados já gravados)
  const atual = db.getDocument(path).obj;
  const total1 = (Number(atual.ida1) || 0) + (Number(atual.volta1) || 0);
  const total2 = (Number(atual.ida2) || 0) + (Number(atual.volta2) || 0);

  let vencedor;
  if (total1 > total2) vencedor = atual.time1;
  else if (total2 > total1) vencedor = atual.time2;
  else {
    // Empate no agregado → desempate por pontos na tabela geral
    const p1 = pontosDoTime(db, atual.time1);
    const p2 = pontosDoTime(db, atual.time2);
    vencedor = p1 >= p2 ? atual.time1 : atual.time2;
  }

  db.updateDocument(path, { vencedor }, ["vencedor"]);

  if (atual.proximaFase && atual.proximoSlot !== undefined && atual.proximoSlot !== null) {
    avancarVencedor(db, torneioDe(atual), atual.proximaFase, atual.proximoSlot, vencedor);
  }
}

function pontosDoTime(db, nome) {
  try {
    const doc = db.getDocument(`${FUTEBOL_COLECAO_TIMES}/${slugify(nome)}`);
    return doc.obj.pontos || 0;
  } catch (e) {
    return 0;
  }
}

function avancarVencedor(db, torneio, fase, slot, vencedor) {
  const confrontos = db.getDocuments(FUTEBOL_COLECAO_MATAMATA);
  const destino = confrontos.find((c) =>
    torneioDe(c.obj) === torneio && c.obj.fase === fase && c.obj.slot === slot);
  if (!destino) return;

  const campo = !destino.obj.time1 ? "time1" : (!destino.obj.time2 ? "time2" : null);
  if (!campo) return; // slot já preenchido (não deveria acontecer)

  const atualizacao = {};
  atualizacao[campo] = vencedor;
  db.updateDocument(destino.path, atualizacao, [campo]);
}

// ==========================================
// GERAR CHAVEAMENTO (via doGet ?action=gerar&torneio=brasil|mundo|geral)
// ==========================================
function nomeFase(timesNaRodada) {
  if (timesNaRodada === 2) return "Final";
  if (timesNaRodada === 4) return "Semifinal";
  if (timesNaRodada === 8) return "Quartas";
  if (timesNaRodada === 16) return "Oitavas";
  return `Fase de ${timesNaRodada}`;
}

function embaralhar(lista, rng) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Função pura (sem Firestore): monta todos os documentos do chaveamento.
// O tamanho é a menor potência de 2 que comporta TODOS os times; as vagas
// que sobram viram BYE e vão pros times de mais pontos (cabeças de chave).
function montarChaveamento(times, torneio, rng) {
  rng = rng || Math.random;
  const ordenados = times.slice().sort((a, b) =>
    (b.pontos || 0) - (a.pontos || 0) || (b.saldoGols || 0) - (a.saldoGols || 0) || a.nome.localeCompare(b.nome));
  const participantes = ordenados.slice(0, MAX_CHAVEAMENTO);
  const N = participantes.length;

  let P = 2;
  while (P < N) P *= 2;
  const nByes = P - N;

  const comBye = participantes.slice(0, nByes);
  const restantes = embaralhar(participantes.slice(nByes), rng);

  let primeiraRodada = comBye.map((t) => ({ time1: t.nome, time2: "", bye: true }));
  for (let i = 0; i < restantes.length; i += 2) {
    primeiraRodada.push({ time1: restantes[i].nome, time2: restantes[i + 1].nome, bye: false });
  }
  primeiraRodada = embaralhar(primeiraRodada, rng);

  // estrutura em memória: rodadas[r][slot]
  const rodadas = [];
  for (let r = P; r >= 2; r = r / 2) {
    const confrontos = [];
    for (let slot = 0; slot < r / 2; slot++) {
      confrontos.push({
        torneio,
        fase: nomeFase(r),
        slot,
        proximaFase: r > 2 ? nomeFase(r / 2) : null,
        proximoSlot: r > 2 ? Math.floor(slot / 2) : null,
        time1: "", time2: "",
        ida1: null, ida2: null, volta1: null, volta2: null,
        pernas1: 0, pernas2: 0,
        vencedor: "", bye: false,
      });
    }
    rodadas.push(confrontos);
  }

  primeiraRodada.forEach((c, slot) => {
    const doc = rodadas[0][slot];
    doc.time1 = c.time1;
    doc.time2 = c.time2;
    if (c.bye) {
      doc.bye = true;
      doc.pernas1 = 2; doc.pernas2 = 2;
      doc.vencedor = c.time1;
    }
  });

  // quem tem BYE já avança pra rodada seguinte
  if (rodadas.length > 1) {
    rodadas[0].forEach((doc) => {
      if (!doc.bye) return;
      const destino = rodadas[1][doc.proximoSlot];
      if (!destino.time1) destino.time1 = doc.vencedor; else destino.time2 = doc.vencedor;
    });
  }

  const docs = [];
  rodadas.forEach((confrontos, idx) => {
    const r = P / Math.pow(2, idx);
    confrontos.forEach((c) => docs.push({ id: `${torneio}-${r}-${c.slot}`, dados: c }));
  });
  return { docs, tamanho: P, byes: nByes, participantes: N };
}

function gerarTorneio(torneio) {
  if (!Object.prototype.hasOwnProperty.call(TORNEIOS, torneio)) {
    return "Erro: torneio inválido (use brasil, mundo ou geral).";
  }
  const db = getFirestoreDb();
  const todos = db.getDocuments(FUTEBOL_COLECAO_TIMES).map((d) => d.obj).filter((t) => t.nome);
  const filtroPais = TORNEIOS[torneio];
  const elegiveis = filtroPais ? todos.filter((t) => t.pais === filtroPais) : todos;
  if (elegiveis.length < 2) {
    return `Erro: precisa de pelo menos 2 times cadastrados (${torneio}: ${elegiveis.length}).`;
  }

  // apaga só os confrontos DESTE chaveamento (os outros ficam intactos)
  db.getDocuments(FUTEBOL_COLECAO_MATAMATA)
    .filter((c) => torneioDe(c.obj) === torneio)
    .forEach((c) => db.deleteDocument(c.path));

  const chave = montarChaveamento(elegiveis, torneio);
  chave.docs.forEach((d) => db.createDocument(`${FUTEBOL_COLECAO_MATAMATA}/${d.id}`, d.dados));

  const cortados = elegiveis.length - chave.participantes;
  return `Chaveamento "${torneio}" gerado: ${chave.participantes} times em ${chave.tamanho} vagas (${chave.byes} BYE).` +
    (cortados > 0 ? ` Atenção: só os ${MAX_CHAVEAMENTO} melhores entraram (${cortados} ficaram de fora).` : "");
}

function doGet(e) {
  const acao = e && e.parameter ? e.parameter.action : "";
  if (acao === "gerar") {
    return ContentService.createTextOutput(gerarTorneio((e.parameter.torneio || "brasil").toLowerCase()));
  }
  if (acao === "encerrar") {
    return ContentService.createTextOutput(encerrarTemporada());
  }
  return ContentService.createTextOutput("OK — use ?action=gerar&torneio=brasil|mundo|geral ou ?action=encerrar");
}

// ==========================================
// ENCERRAR TEMPORADA: salva recordes + campeões, zera estatísticas,
// aplica promoção/rebaixamento (6 sobem / 6 descem por divisão).
// ==========================================
function encerrarTemporada() {
  const db = getFirestoreDb();
  const todos = db.getDocuments(FUTEBOL_COLECAO_TIMES).map((d) => d.obj);
  if (!todos.length) return "Erro: nenhum time cadastrado.";

  const ano = new Date().getFullYear();

  // Campeão geral = time com mais pontos entre todos
  const campeaoGeral = todos.reduce((a, b) => ((b.pontos || 0) > (a.pontos || 0) ? b : a));

  // Campeão de cada divisão (país + divisão)
  const grupos = {};
  todos.forEach((t) => {
    const chave = `${t.pais}-${t.divisao}`;
    if (!grupos[chave]) grupos[chave] = [];
    grupos[chave].push(t);
  });
  const campeoesPorDivisao = {};
  Object.keys(grupos).forEach((chave) => {
    const campeao = grupos[chave].reduce((a, b) => ((b.pontos || 0) > (a.pontos || 0) ? b : a));
    campeoesPorDivisao[chave] = campeao.nome;
  });

  // Recordes (mesmas métricas já usadas no dashboard)
  const metricas = [
    { id: "v_max", label: "Mais Vitórias", campo: "vitorias", tipo: "max" },
    { id: "v_min", label: "Menos Vitórias", campo: "vitorias", tipo: "min" },
    { id: "e_max", label: "Mais Empates", campo: "empates", tipo: "max" },
    { id: "e_min", label: "Menos Empates", campo: "empates", tipo: "min" },
    { id: "d_max", label: "Mais Derrotas", campo: "derrotas", tipo: "max" },
    { id: "d_min", label: "Menos Derrotas", campo: "derrotas", tipo: "min" },
    { id: "gm_max", label: "Melhor Ataque", campo: "golsMarcados", tipo: "max" },
    { id: "gm_min", label: "Pior Ataque", campo: "golsMarcados", tipo: "min" },
    { id: "gs_min", label: "Melhor Defesa", campo: "golsSofridos", tipo: "min" },
    { id: "gs_max", label: "Pior Defesa", campo: "golsSofridos", tipo: "max" },
    { id: "sg_max", label: "Maior Saldo", campo: "saldoGols", tipo: "max" },
    { id: "sg_min", label: "Pior Saldo", campo: "saldoGols", tipo: "min" },
    { id: "ap_max", label: "Melhor Aproveitamento", campo: "aproveitamento", tipo: "max" },
    { id: "j_max", label: "Mais Jogos", campo: "jogos", tipo: "max" },
  ];
  const recordes = {};
  metricas.forEach((m) => {
    const melhor = todos.reduce((a, b) => {
      const va = a[m.campo] || 0, vb = b[m.campo] || 0;
      return (m.tipo === "max" ? vb > va : vb < va) ? b : a;
    });
    recordes[m.id] = { label: m.label, time: melhor.nome, valor: melhor[m.campo] || 0 };
  });

  // Arquiva
  db.createDocument(`${FUTEBOL_COLECAO_TEMPORADAS}/${ano}`, {
    ano, encerradaEm: new Date(),
    campeaoGeral: campeaoGeral.nome,
    campeoesPorDivisao, recordes,
  });

  // Promoção/rebaixamento entre divisões vizinhas (dinâmicas: A, B, C...)
  aplicarPromocaoRebaixamento(db, todos);

  // Zera estatísticas de todos (mantém cadastro: nome/logo/país/divisão já atualizada)
  const todosDocs = db.getDocuments(FUTEBOL_COLECAO_TIMES);
  todosDocs.forEach((d) => {
    db.updateDocument(
      d.path,
      {
        pontos: 0, jogos: 0, vitorias: 0, empates: 0, derrotas: 0,
        golsMarcados: 0, golsSofridos: 0, saldoGols: 0, aproveitamento: 0,
        ultimoPlacar: "", posicaoAtual: 0, posicaoAnterior: 0, tendencia: "igual",
      },
      ["pontos", "jogos", "vitorias", "empates", "derrotas", "golsMarcados", "golsSofridos", "saldoGols", "aproveitamento", "ultimoPlacar", "posicaoAtual", "posicaoAnterior", "tendencia"]
    );
  });

  return `Temporada ${ano} encerrada! Campeão geral: ${campeaoGeral.nome}. Promoção/rebaixamento aplicado.`;
}

// Função pura: decide quem sobe/desce. Divisões dinâmicas (A, B, C...): entre
// cada par de divisões vizinhas, os N piores da de cima trocam de lugar com os
// N melhores da de baixo. N é reduzido se a divisão for pequena demais, pra
// ninguém ser promovido e rebaixado ao mesmo tempo.
function planejarPromocoes(times, n) {
  const porPais = {};
  times.forEach((t) => {
    if (!porPais[t.pais]) porPais[t.pais] = {};
    if (!porPais[t.pais][t.divisao]) porPais[t.pais][t.divisao] = [];
    porPais[t.pais][t.divisao].push(t);
  });

  const ordenar = (lista) => lista.slice().sort((a, b) =>
    (b.pontos || 0) - (a.pontos || 0) || (b.saldoGols || 0) - (a.saldoGols || 0) ||
    (b.golsMarcados || 0) - (a.golsMarcados || 0) || a.nome.localeCompare(b.nome));

  const movimentos = [];
  Object.keys(porPais).forEach((pais) => {
    const letras = Object.keys(porPais[pais]).sort();
    for (let i = 0; i < letras.length - 1; i++) {
      const cima = ordenar(porPais[pais][letras[i]]);
      const baixo = ordenar(porPais[pais][letras[i + 1]]);
      const k = Math.min(n, Math.floor(cima.length / 2), Math.floor(baixo.length / 2));
      if (k <= 0) continue;
      cima.slice(cima.length - k).forEach((t) =>
        movimentos.push({ nome: t.nome, pais, de: letras[i], para: letras[i + 1] }));
      baixo.slice(0, k).forEach((t) =>
        movimentos.push({ nome: t.nome, pais, de: letras[i + 1], para: letras[i] }));
    }
  });
  return movimentos;
}

function aplicarPromocaoRebaixamento(db, todos) {
  const movimentos = planejarPromocoes(todos, PROMOVE_REBAIXA);
  movimentos.forEach((m) => {
    db.updateDocument(`${FUTEBOL_COLECAO_TIMES}/${slugify(m.nome)}`, { divisao: m.para }, ["divisao"]);
  });
  return movimentos;
}

// ==========================================
// MIGRAÇÃO ÚNICA: importa a planilha "Tabelona" atual pro Firestore.
// Roda essa função UMA VEZ (▶ no editor, com essa aba selecionada) ANTES
// de trocar a URL no app do celular. Ela precisa estar colada no MESMO
// projeto de Apps Script vinculado à planilha (Extensões > Apps Script
// dentro da própria Tabelona), senão SpreadsheetApp não acha a planilha.
// ==========================================
function migrarDaPlanilha() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheets()[0]; // "Tabelona"
  const linhas = sheet.getDataRange().getValues().slice(1); // ignora cabeçalho

  const db = getFirestoreDb();
  let importados = 0;

  linhas.forEach((row) => {
    const nome = (row[1] || "").toString().trim();
    if (!nome) return;

    const tendenciaIcone = (row[18] || "").toString().trim();
    let tendencia = "igual";
    if (tendenciaIcone === "▲") tendencia = "sobe";
    else if (tendenciaIcone === "▼") tendencia = "desce";

    const dados = {
      nome,
      logo: (row[0] || "").toString().trim(),
      pais: (row[12] || "Brasil").toString().trim(),
      divisao: (row[13] || "A").toString().trim(),
      pontos: Number(row[2]) || 0,
      jogos: Number(row[3]) || 0,
      vitorias: Number(row[4]) || 0,
      empates: Number(row[5]) || 0,
      derrotas: Number(row[6]) || 0,
      golsMarcados: Number(row[7]) || 0,
      golsSofridos: Number(row[8]) || 0,
      saldoGols: Number(row[9]) || 0,
      aproveitamento: parseFloat((row[10] || "0").toString().replace("%", "").replace(",", ".")) || 0,
      ultimoPlacar: (row[14] || "").toString().trim(),
      posicaoAtual: Number(row[16]) || 0,
      posicaoAnterior: Number(row[17]) || 0,
      tendencia,
    };

    db.createDocument(`${FUTEBOL_COLECAO_TIMES}/${slugify(nome)}`, dados);
    importados++;
  });

  Logger.log(`Migração concluída: ${importados} times importados pro Firestore.`);
  return `${importados} times importados.`;
}

// ==========================================
// TESTE MANUAL — roda essa função no editor (▶) pra validar a conexão
// ==========================================
function testarConexaoFutebol() {
  const db = getFirestoreDb();
  const doc = db.createDocument(`${FUTEBOL_COLECAO_TIMES}/teste-fc`, {
    nome: "Teste FC", logo: "", pais: "Brasil", divisao: "A",
    pontos: 0, jogos: 0, vitorias: 0, empates: 0, derrotas: 0,
    golsMarcados: 0, golsSofridos: 0, saldoGols: 0, aproveitamento: 0,
    ultimoPlacar: "", posicaoAtual: 0, posicaoAnterior: 0, tendencia: "igual",
  });
  Logger.log("Documento de teste criado: " + doc.path);
}

// ==========================================
// UTILITÁRIO (roda 1 vez no editor): grava a bandeira 🇧🇷 em todos os times do
// Brasil que ainda não têm país definido. Times do Mundo você define pelo
// dashboard (clique na bandeirinha do time).
// ==========================================
function preencherBandeirasBrasil() {
  const db = getFirestoreDb();
  let n = 0;
  db.getDocuments(FUTEBOL_COLECAO_TIMES).forEach((d) => {
    if (d.obj.pais === "Brasil" && !d.obj.paisCodigo) {
      db.updateDocument(d.path, { paisCodigo: "br", bandeira: "🇧🇷" }, ["paisCodigo", "bandeira"]);
      n++;
    }
  });
  Logger.log(`${n} times do Brasil atualizados com a bandeira.`);
  return n;
}
