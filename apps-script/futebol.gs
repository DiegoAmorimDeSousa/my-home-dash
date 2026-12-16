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
// Copas: [primeira, última] posição do Brasil A e do Mundo A na temporada encerrada.
const COPAS = { libertadores: [1, 6], sulamericana: [7, 12] };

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

// ==========================================
// CHAVE — o endereço deste web app está no repositório público, então toda
// chamada precisa trazer a chave guardada em Propriedades do Script →
// CHAVE_PAINEL. Sem a propriedade, recusa tudo (falha fechada).
// O celular manda a chave no corpo ("chave": "...") ou no endereço (?chave=...);
// o painel pede a chave uma vez e guarda só naquele aparelho.
// ==========================================
function chaveValida(chave) {
  const certa = PropertiesService.getScriptProperties().getProperty("CHAVE_PAINEL");
  if (!certa || !chave) return false;
  const a = String(chave), b = String(certa);
  if (a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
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
    const chave = data.chave || (e.parameter && e.parameter.chave);
    if (!chaveValida(chave)) return criarResposta("Erro", "Chave inválida");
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

    processarCopas(db, timeA, golsA);
    processarCopas(db, timeB, golsB);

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
    if (m.vencedor || m.fase === "Grupos") return; // já resolvido (ou BYE); grupos das copas são à parte
    const lim = limitePernas(m);
    const aguardando =
      (m.time1 === nome && (m.pernas1 || 0) < lim) || (m.time2 === nome && (m.pernas2 || 0) < lim);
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
  const lim = limitePernas(m);
  if (pernas1Depois === lim && pernas2Depois === lim) {
    fecharConfronto(db, confronto.path);
  }
}

function fecharConfronto(db, path) {
  // Relê o documento (garantia de ter os dois lados já gravados)
  const atual = db.getDocument(path).obj;
  let vencedor = vencedorDoConfronto(atual);
  if (!vencedor) {
    // Empate no agregado (sem campanha de copa) → desempate por pontos na tabela geral
    const p1 = pontosDoTime(db, atual.time1);
    const p2 = pontosDoTime(db, atual.time2);
    vencedor = p1 >= p2 ? atual.time1 : atual.time2;
  }

  db.updateDocument(path, { vencedor }, ["vencedor"]);

  if (atual.proximaFase && atual.proximoSlot !== undefined && atual.proximoSlot !== null) {
    avancarVencedor(db, torneioDe(atual), atual.proximaFase, atual.proximoSlot, vencedor, semente(atual, vencedor));
  }
}

// Quantos jogos cada lado faz no confronto: 2 (ida e volta) ou 1 (final única).
function limitePernas(m) {
  return m.jogoUnico ? 1 : 2;
}

// Função pura: quem passa pelo agregado; empate → melhor campanha (semente
// menor, nas copas). Sem semente e empatado → null (quem chama desempata).
function vencedorDoConfronto(m) {
  const total1 = (Number(m.ida1) || 0) + (Number(m.volta1) || 0);
  const total2 = (Number(m.ida2) || 0) + (Number(m.volta2) || 0);
  if (total1 > total2) return m.time1;
  if (total2 > total1) return m.time2;
  if (m.seed1 != null && m.seed2 != null) return m.seed1 <= m.seed2 ? m.time1 : m.time2;
  return null;
}

function pontosDoTime(db, nome) {
  try {
    const doc = db.getDocument(`${FUTEBOL_COLECAO_TIMES}/${slugify(nome)}`);
    return doc.obj.pontos || 0;
  } catch (e) {
    return 0;
  }
}

function avancarVencedor(db, torneio, fase, slot, vencedor, seed) {
  const confrontos = db.getDocuments(FUTEBOL_COLECAO_MATAMATA);
  const destino = confrontos.find((c) =>
    torneioDe(c.obj) === torneio && c.obj.fase === fase && c.obj.slot === slot);
  if (!destino) return;

  const campo = !destino.obj.time1 ? "time1" : (!destino.obj.time2 ? "time2" : null);
  if (!campo) return; // slot já preenchido (não deveria acontecer)

  const atualizacao = {};
  atualizacao[campo] = vencedor;
  if (seed != null) atualizacao[campo === "time1" ? "seed1" : "seed2"] = seed; // copas: campanha desempata
  db.updateDocument(destino.path, atualizacao, Object.keys(atualizacao));
}

// ==========================================
// COPAS — Libertadores (1º–6º) e Sul-Americana (7º–12º) do Brasil A e do
// Mundo A. Fase de grupos (3 grupos de 4, 2 de cada país, turno e returno)
// e mata-mata por campanha (quartas e semi ida/volta, final única).
// Tudo na coleção "matamata": jogos de grupo têm fase "Grupos"; cada jogo
// real do time preenche o PRÓXIMO jogo dele no grupo (menor rodada).
// ==========================================
const GRUPOS = ["A", "B", "C"];
// Turno (rodadas 1–3) de 4 times [0,1,2,3]; o returno inverte o mando.
const RODADAS_TURNO = [[[0, 1], [2, 3]], [[0, 2], [1, 3]], [[0, 3], [1, 2]]];

const ordenarPorCampanha = (lista) => lista.slice().sort((a, b) =>
  (b.pontos || 0) - (a.pontos || 0) || (b.saldo || 0) - (a.saldo || 0) ||
  (b.golsMarcados || 0) - (a.golsMarcados || 0) || String(a.nome).localeCompare(String(b.nome)));

// Função pura: { brasil: [nomes 1º…12º], mundo: [...] } → docs dos grupos das duas copas.
function montarCopas(listas, rng) {
  rng = rng || Math.random;
  const docs = [];
  Object.keys(COPAS).forEach((copa) => {
    const [de, ate] = COPAS[copa];
    const br = listas.brasil.slice(de - 1, ate), mu = listas.mundo.slice(de - 1, ate);
    if (br.length < 6 || mu.length < 6) return; // divisão pequena demais: sem essa copa
    // potes: melhores 3 e 3 seguintes de cada país, um de cada pote por grupo
    const potes = [br.slice(0, 3), mu.slice(0, 3), br.slice(3, 6), mu.slice(3, 6)].map((p) => embaralhar(p, rng));
    GRUPOS.forEach((grupo, g) => {
      const times = potes.map((p) => p[g]);
      [0, 1].forEach((volta) => RODADAS_TURNO.forEach((jogos, r) => jogos.forEach(([a, b], k) => {
        const rodada = volta * 3 + r + 1;
        const [t1, t2] = volta ? [times[b], times[a]] : [times[a], times[b]];
        docs.push({
          id: `${copa}-grupo${grupo}-r${rodada}-${k}`,
          dados: { torneio: copa, fase: "Grupos", grupo, rodada, slot: k, time1: t1, time2: t2, gols1: null, gols2: null, jogou1: false, jogou2: false },
        });
      })));
    });
  });
  return docs;
}

// Função pura: o jogo de grupo (doc com .obj) de menor rodada que o time ainda não jogou.
function proximoJogoDoGrupo(jogos, nome) {
  const pendentes = jogos.filter((d) => d.obj.fase === "Grupos" &&
    ((d.obj.time1 === nome && !d.obj.jogou1) || (d.obj.time2 === nome && !d.obj.jogou2)));
  pendentes.sort((a, b) => a.obj.rodada - b.obj.rodada);
  return pendentes[0] || null;
}

// Função pura: jogos de grupo (objetos) → { A: [{nome, pontos, saldo, golsMarcados, ...}] } ordenado.
// Só conta jogo fechado (os dois jogaram).
function classificarGrupos(jogos) {
  const tab = {};
  const linha = (grupo, nome) => {
    tab[grupo] = tab[grupo] || {};
    return (tab[grupo][nome] = tab[grupo][nome] || { nome, grupo, jogos: 0, pontos: 0, vitorias: 0, empates: 0, derrotas: 0, golsMarcados: 0, golsSofridos: 0, saldo: 0 });
  };
  jogos.filter((j) => j.fase === "Grupos").forEach((j) => {
    const a = linha(j.grupo, j.time1), b = linha(j.grupo, j.time2);
    if (!(j.jogou1 && j.jogou2)) return;
    [[a, j.gols1, j.gols2], [b, j.gols2, j.gols1]].forEach(([t, gf, gc]) => {
      t.jogos++; t.golsMarcados += gf; t.golsSofridos += gc; t.saldo = t.golsMarcados - t.golsSofridos;
      if (gf > gc) { t.vitorias++; t.pontos += 3; } else if (gf === gc) { t.empates++; t.pontos += 1; } else t.derrotas++;
    });
  });
  const saida = {};
  Object.keys(tab).sort().forEach((g) => { saida[g] = ordenarPorCampanha(Object.values(tab[g])); });
  return saida;
}

// Função pura: os 8 do mata-mata, do melhor pro pior: 1ºs, 2ºs, 2 melhores 3ºs.
function classificadosDaCopa(grupos) {
  const pos = (i) => ordenarPorCampanha(Object.keys(grupos).map((g) => grupos[g][i]).filter(Boolean));
  return [...pos(0), ...pos(1), ...pos(2).slice(0, 2)].map((t) => t.nome);
}

// Função pura: chave das copas pelas sementes (1×8, 4×5, 2×7, 3×6). Mesmo
// formato do montarChaveamento; a final é jogo único.
function montarMataMataCopa(copa, seeds) {
  const doc = (r, slot, extra) => ({
    id: `${copa}-${r}-${slot}`,
    dados: Object.assign({
      torneio: copa, fase: nomeFase(r), slot,
      proximaFase: r > 2 ? nomeFase(r / 2) : null, proximoSlot: r > 2 ? Math.floor(slot / 2) : null,
      time1: "", time2: "", ida1: null, ida2: null, volta1: null, volta2: null,
      pernas1: 0, pernas2: 0, vencedor: "", bye: false,
    }, extra || {}),
  });
  const pares = [[1, 8], [4, 5], [2, 7], [3, 6]];
  return [
    ...pares.map(([a, b], slot) => doc(8, slot, { time1: seeds[a - 1], time2: seeds[b - 1], seed1: a, seed2: b })),
    doc(4, 0), doc(4, 1),
    doc(2, 0, { jogoUnico: true }),
  ];
}

// Quando um time avança, a semente dele vai junto (desempate da fase seguinte).
function semente(m, nome) {
  return m.time1 === nome ? m.seed1 : m.time2 === nome ? m.seed2 : null;
}

// Função pura: { brasil, mundo } (nomes, 1º…12º) a partir da foto do histórico
// do painel ({ slug: [pais, divisao, pontos, jogos, v, e, d, gm, gs] }).
function listasDaFoto(foto, nomes) {
  const da = (pais) => ordenarPorCampanha(Object.keys(foto)
    .filter((s) => foto[s][0] === pais && foto[s][1] === "A")
    .map((s) => ({ nome: nomes[s] || s, pontos: Number(foto[s][2]) || 0, golsMarcados: Number(foto[s][7]) || 0, saldo: (Number(foto[s][7]) || 0) - (Number(foto[s][8]) || 0) })))
    .slice(0, 12).map((t) => t.nome);
  return { brasil: da("Brasil"), mundo: da("Mundo") };
}

// Mesma coisa a partir dos times do banco (antes de zerar a temporada).
function listasDosTimes(todos) {
  const da = (pais) => ordenarPorCampanha(todos.filter((t) => t.pais === pais && t.divisao === "A")
    .map((t) => ({ nome: t.nome, pontos: t.pontos || 0, golsMarcados: t.golsMarcados || 0, saldo: t.saldoGols || 0 })))
    .slice(0, 12).map((t) => t.nome);
  return { brasil: da("Brasil"), mundo: da("Mundo") };
}

// Apaga as copas antigas (grupos e mata-mata) e cria os grupos novos.
function gerarCopas(db, listas) {
  db.getDocuments(FUTEBOL_COLECAO_MATAMATA)
    .filter((c) => Object.prototype.hasOwnProperty.call(COPAS, torneioDe(c.obj)))
    .forEach((c) => db.deleteDocument(c.path));
  const docs = montarCopas(listas);
  docs.forEach((d) => db.createDocument(`${FUTEBOL_COLECAO_MATAMATA}/${d.id}`, d.dados));
  const qtd = Object.keys(COPAS).filter((c) => docs.some((d) => d.dados.torneio === c)).length;
  return qtd ? `Copas sorteadas: ${qtd} (${docs.length} jogos de grupo).` : "Copas: times insuficientes no Brasil A/Mundo A.";
}

// ?action=copas&dia=AAAA-MM-DD — gera as copas pela foto do painel daquele dia
// (usado na 1ª edição, porque a classificação final de 2026 não ficou salva).
function gerarCopasDaFoto(dia) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return "Erro: use ?action=copas&dia=AAAA-MM-DD";
  const db = getFirestoreDb();
  let foto;
  try { foto = db.getDocument(`futebolHistorico/${dia}`).obj.times; } catch (e) { return `Erro: não há foto do dia ${dia}.`; }
  const nomes = {};
  db.getDocuments(FUTEBOL_COLECAO_TIMES).forEach((d) => { nomes[d.path.split("/").pop()] = d.obj.nome; });
  return gerarCopas(db, listasDaFoto(foto, nomes));
}

// Um jogo real do time: preenche o próximo jogo dele no grupo de cada copa.
// Quando o último jogo de grupo de uma copa fecha, monta o mata-mata dela.
function processarCopas(db, nome, gols) {
  const todos = db.getDocuments(FUTEBOL_COLECAO_MATAMATA);
  Object.keys(COPAS).forEach((copa) => {
    const daCopa = todos.filter((d) => torneioDe(d.obj) === copa);
    const jogo = proximoJogoDoGrupo(daCopa, nome);
    if (!jogo) return;
    const lado = jogo.obj.time1 === nome && !jogo.obj.jogou1 ? 1 : 2;
    const at = {};
    at["gols" + lado] = gols;
    at["jogou" + lado] = true;
    db.updateDocument(jogo.path, at, Object.keys(at));
    Object.assign(jogo.obj, at);

    const grupos = daCopa.filter((d) => d.obj.fase === "Grupos").map((d) => d.obj);
    const acabou = grupos.every((j) => j.jogou1 && j.jogou2);
    const temChave = daCopa.some((d) => d.obj.fase !== "Grupos");
    if (!acabou || temChave) return;
    const seeds = classificadosDaCopa(classificarGrupos(grupos));
    montarMataMataCopa(copa, seeds).forEach((d) => db.createDocument(`${FUTEBOL_COLECAO_MATAMATA}/${d.id}`, d.dados));
  });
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
  if (acao && !chaveValida(e.parameter.chave)) return ContentService.createTextOutput("Chave inválida");
  if (acao === "gerar") {
    return ContentService.createTextOutput(gerarTorneio((e.parameter.torneio || "brasil").toLowerCase()));
  }
  if (acao === "encerrar") {
    return ContentService.createTextOutput(encerrarTemporada());
  }
  if (acao === "copas") {
    return ContentService.createTextOutput(gerarCopasDaFoto(e.parameter.dia || ""));
  }
  return ContentService.createTextOutput("OK — use ?action=gerar&torneio=brasil|mundo|geral, ?action=encerrar ou ?action=copas&dia=AAAA-MM-DD, sempre com &chave=...");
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

  // Copas da próxima temporada, pela classificação final (antes de zerar)
  const copas = gerarCopas(db, listasDosTimes(todos));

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
        atualizadoEm: new Date(), // o painel percebe a virada da temporada por aqui
      },
      ["pontos", "jogos", "vitorias", "empates", "derrotas", "golsMarcados", "golsSofridos", "saldoGols", "aproveitamento", "ultimoPlacar", "posicaoAtual", "posicaoAnterior", "tendencia", "atualizadoEm"]
    );
  });

  return `Temporada ${ano} encerrada! Campeão geral: ${campeaoGeral.nome}. Promoção/rebaixamento aplicado. ${copas}`;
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
