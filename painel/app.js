// Painel da casa (index.html): relógio, clima, navegação entre abas e a tela
// de Início — tarefas de hoje (marcáveis), boss, gastos do mês e futebol.
// Todas as abas (Tarefas, Casa, Finanças, Futebol, Valorant) são nativas.
import { db, entrar, definirPedidoDeLogin, collection, doc, query, where, onSnapshot, Timestamp } from "../shared/firebase.js";
import {
  iniciarStore, onStoreChange, getOwners, exportState, processRollover, getBossState, todayStr,
} from "./tarefas/store.js";
import { DOIS, tarefasDoDia, contagemDoDia } from "./tarefas/logica.js";
import { vigiarBoss } from "./tarefas/boss.js";
import { vigiarVersao } from "./atualizar.js";
import { corPara } from "./financas/categorias.js";
import { resumoMes, ranking, chaveMes } from "./financas/logica.js";
import { LOCAL_CLIMA, VOLTAR_INICIO_MIN, FUTEBOL_RESUMO, VALORANT_RESUMO, VENCIMENTOS } from "./config.js";
import { vencendo, textoVencimento } from "./vencimentos.js";
import { iniciarCasa, casaVisivel } from "./casa/tela.js";
import { iniciarTarefasAba, tarefasVisivel, marcarComPergunta, selosHtml } from "./tarefas/tela.js";
import { financasVisivel } from "./financas/tela.js";
import { receberItens as financasItens } from "./financas/contas.js";
import { vigiarHistorico } from "./futebol/historico.js";
import { futebolVisivel } from "./futebol/tela.js";
import { valorantVisivel } from "./valorant/tela.js";
import { lerAba } from "./valorant/dados.js";
import { timesDaClassificacao, ordenarValorant, proximosJogos, quandoJogo } from "./valorant/logica.js";
import { integracoesVisivel } from "./integracoes/tela.js";
import "./futebol/graficos.js";
import "./futebol/matamata.js";
import "./futebol/copas.js";
import "./futebol/titulos.js";
import "./futebol/gerenciar.js";
import { fecharFolha, folhaAberta, pedirLogin } from "./folha.js";
import { esc, brl, CHECK } from "./util.js";
import { pontuacaoComodos, sobraDoMes, comprasPossiveis, prioridadesCasa } from "./casa/logica.js";
import "./casa/ligar-gastos.js"; // folha "Isso teve gasto?" ao marcar item da Casa

const $ = (id) => document.getElementById(id);

// ── RELÓGIO ─────────────────────────────────────────────────────────────────
function relogio() {
  const agora = new Date();
  $("relogio").textContent = agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  $("data").textContent = agora.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}
relogio();
setInterval(relogio, 1000);

// ── VENCIMENTOS (token etc.) ────────────────────────────────────────────────
function renderVencimentos() {
  const el = $("vencimentos");
  const lista = vencendo(VENCIMENTOS, todayStr(), 30);
  el.hidden = !lista.length;
  el.innerHTML = lista.map((v) => `<p class="vencimento${v.dias < 0 ? " vencido" : ""}" title="${esc(v.como || "")}">⚠️ ${esc(textoVencimento(v))}</p>`).join("");
}
renderVencimentos();
setInterval(renderVencimentos, 60 * 60 * 1000);

// ── CLIMA (Open-Meteo) ──────────────────────────────────────────────────────
const CLIMA = [
  [[0], "☀️", "Céu limpo"], [[1, 2], "🌤️", "Poucas nuvens"], [[3], "☁️", "Nublado"],
  [[45, 48], "🌫️", "Neblina"], [[51, 53, 55, 56, 57], "🌦️", "Garoa"],
  [[61, 63, 65, 66, 67, 80, 81, 82], "🌧️", "Chuva"], [[71, 73, 75, 77, 85, 86], "❄️", "Neve"],
  [[95, 96, 99], "⛈️", "Tempestade"],
];
const climaDe = (cod) => CLIMA.find(([cods]) => cods.includes(cod)) || [[], "🌡️", ""];

async function atualizarClima() {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${LOCAL_CLIMA.lat}&longitude=${LOCAL_CLIMA.lon}`
      + "&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"
      + "&timezone=auto&forecast_days=4";
    const c = await fetch(url).then((r) => { if (!r.ok) throw new Error(`Open-Meteo ${r.status}`); return r.json(); });
    const [, icone, texto] = climaDe(c.current.weather_code);
    const d = c.daily;
    const dias = d.time.slice(1, 4).map((dia, i) => {
      const nome = new Date(dia + "T12:00").toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
      return `<div class="clima-dia"><span>${nome}</span><span>${climaDe(d.weather_code[i + 1])[1]}</span><b>${Math.round(d.temperature_2m_max[i + 1])}°</b></div>`;
    }).join("");
    const chuva = d.precipitation_probability_max[0];
    $("clima").innerHTML = `
      <span class="clima-icone">${icone}</span>
      <div><span class="clima-temp">${Math.round(c.current.temperature_2m)}°</span></div>
      <div>${texto}<br>${Math.round(d.temperature_2m_max[0])}° / ${Math.round(d.temperature_2m_min[0])}°${chuva >= 30 ? ` · chuva ${chuva}%` : ""}</div>
      <div class="clima-dias">${dias}</div>`;
  } catch (e) {
    // Mantém a última previsão na tela e tenta de novo em 2 minutos.
    console.error("Clima:", e);
    setTimeout(atualizarClima, 2 * 60 * 1000);
  }
}
atualizarClima();
setInterval(atualizarClima, 30 * 60 * 1000);

// ── NAVEGAÇÃO ───────────────────────────────────────────────────────────────
let vistaAtual = "inicio";
window.irPara = function (vista) {
  // Trocar de aba (inclusive a volta automática pro Início) fecha qualquer folha aberta.
  if (vista !== vistaAtual && folhaAberta()) fecharFolha();
  vistaAtual = vista;
  document.querySelectorAll(".vista").forEach((v) => v.classList.toggle("ativa", v.id === `vista-${vista}`));
  document.querySelectorAll(".aba").forEach((b) => b.classList.toggle("ativa", b.dataset.vista === vista));
  casaVisivel(vista === "casa");
  tarefasVisivel(vista === "tarefas");
  financasVisivel(vista === "financas");
  futebolVisivel(vista === "futebol");
  valorantVisivel(vista === "valorant");
  integracoesVisivel(vista === "integracoes");
};

// Abrir direto numa aba pelo # da URL (…/#tarefas, #casa, #financas, #futebol, #valorant, #integracoes) —
// é o link das mensagens do Telegram. Só depois do login (as abas começam a ler
// o banco ao abrir). Usado o #, ele sai da URL: tocar no link de novo volta a
// funcionar e um recarregamento (ex.: versão nova) não reabre a aba.
function abrirPeloHash() {
  const vista = location.hash.slice(1);
  if (!vista) return;
  history.replaceState(null, "", location.pathname + location.search);
  if (vista !== vistaAtual && document.getElementById(`vista-${vista}`)) irPara(vista);
}

// Painel de parede: depois de um tempo parado, volta sozinho pro Início.
let ultimoToque = Date.now();
["pointerdown", "keydown", "wheel"].forEach((ev) => window.addEventListener(ev, () => { ultimoToque = Date.now(); }, { passive: true }));
setInterval(() => {
  if (vistaAtual !== "inicio" && Date.now() - ultimoToque > VOLTAR_INICIO_MIN * 60 * 1000) irPara("inicio");
}, 15000);

// ── TAREFAS DE HOJE ─────────────────────────────────────────────────────────
const CLASSE_PESSOA = { Diego: "diego", Beatriz: "bia" };

function anel(feitas, total) {
  const r = 24, c = 2 * Math.PI * r;
  const pct = total ? feitas / total : 0;
  return `<svg class="anel" viewBox="0 0 58 58" aria-hidden="true">
    <circle class="anel-fundo" cx="29" cy="29" r="${r}"/>
    <circle class="anel-valor" cx="29" cy="29" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct)}"/>
  </svg>`;
}

// Pendentes primeiro; feitas recolhidas num "✓ N feitas" que abre ao tocar.
const feitasAbertas = new Set();

function linhaHoje(lista, { task, feita, atraso, por }) {
  const meta = [
    task.hora ? esc(task.hora) : "",
    selosHtml({ task, atraso }),
    feita && por ? `<span class="tf-por">${esc(por === "Beatriz" ? "Bia" : por)}</span>` : "",
  ].join("");
  return `<button class="tarefa ${feita ? "feita" : ""}" onclick="marcarTarefa('${lista}','${task.id}')" aria-pressed="${feita}">
    <span class="caixa">${CHECK}</span>
    <span class="tarefa-texto"><span class="tarefa-nome">${esc(task.nome)}</span>${meta ? `<span class="tarefa-hora">${meta}</span>` : ""}</span>
  </button>`;
}

function listaHoje(st, lista, hoje) {
  const linhas = tarefasDoDia(st, lista, hoje);
  const pendentes = linhas.filter((l) => !l.feita);
  const feitas = linhas.filter((l) => l.feita);
  const aberta = feitasAbertas.has(lista);
  return `${pendentes.map((l) => linhaHoje(lista, l)).join("")}
    ${feitas.length ? `<button class="hoje-feitas" onclick="alternarFeitas('${lista}')" aria-expanded="${aberta}">✓ ${feitas.length} feita${feitas.length === 1 ? "" : "s"} <span>${aberta ? "esconder" : "ver"}</span></button>` : ""}
    ${aberta ? feitas.map((l) => linhaHoje(lista, l)).join("") : ""}`;
}

function renderHoje() {
  const hoje = todayStr();
  const st = exportState();
  const pessoas = getOwners().map((dono) => {
    const { feitas, total } = contagemDoDia(st, dono, hoje);
    const completa = total > 0 && feitas === total;
    const conta = !total ? "Nenhuma tarefa hoje" : completa ? "Tudo feito hoje!" : `${feitas} de ${total} feitas`;
    return `<div class="pessoa ${CLASSE_PESSOA[dono] || ""} ${completa ? "completa" : ""}">
      <div class="pessoa-topo">${anel(feitas, total)}
        <div><div class="pessoa-nome">${esc(dono)}</div><div class="pessoa-conta">${conta}</div></div>
      </div>
      <div class="lista">${total ? listaHoje(st, dono, hoje) : '<p class="lista-vazia">Cadastre tarefas na aba Tarefas.</p>'}</div>
    </div>`;
  }).join("");
  let dois = "";
  if ((st.tasks[DOIS] || []).length) {
    const { feitas, total } = contagemDoDia(st, DOIS, hoje);
    dois = `<div class="pessoa dois hoje-dois">
      <div class="hoje-dois-topo"><span class="pessoa-nome">Dos dois</span>
        <span class="pessoa-conta">${!total ? "Nada pra hoje" : feitas === total ? "Tudo feito hoje!" : `${feitas} de ${total} feitas`}</span></div>
      <div class="lista">${listaHoje(st, DOIS, hoje)}</div>
    </div>`;
  }
  $("hoje-pessoas").innerHTML = dois + pessoas;
}

window.alternarFeitas = function (lista) {
  if (feitasAbertas.has(lista)) feitasAbertas.delete(lista); else feitasAbertas.add(lista);
  renderHoje();
};

window.marcarTarefa = async function (lista, id) {
  await marcarComPergunta(lista, id, todayStr());
  renderHoje();
};

function renderBoss() {
  const b = getBossState();
  if (!b) { $("boss-mini").innerHTML = '<p class="carregando">Sorteando boss…</p>'; return; }
  const pct = Math.max(0, Math.round((b.vidaAtual / b.vidaMaxima) * 100));
  $("boss-mini").innerHTML = `
    ${b.sprite ? `<img src="${esc(b.sprite)}" alt="">` : ""}
    <div class="boss-info">
      <div class="boss-nome">${esc((b.nome || "").toLowerCase())}</div>
      <div class="boss-sala">Sala ${b.salaId} · vocês dois contra ele</div>
      <div class="boss-vida"><div style="width:${pct}%"></div></div>
    </div>
    <div class="boss-hp">${b.vidaAtual}<small>de ${b.vidaMaxima} HP</small></div>`;
}

async function iniciarTarefas() {
  try {
    await iniciarStore();
  } catch (e) {
    console.error("Tarefas:", e);
    $("hoje-pessoas").innerHTML = '<p class="erro">Não consegui ler as tarefas. Confira se as regras do Firestore liberam a coleção "tarefas".</p>';
    $("boss-mini").innerHTML = "";
    $("tarefas-raiz").innerHTML = '<div class="bloco"><p class="erro">Não consegui ler as tarefas. Confira as regras do Firestore pra "tarefas".</p></div>';
    return;
  }
  iniciarTarefasAba();
  const tudo = () => { renderHoje(); renderBoss(); };
  onStoreChange(tudo);
  tudo();
  vigiarBoss(); // depois dos renders: o golpe anima os sprites já redesenhados
  await processRollover().catch((e) => console.error(e));
  // Virada do dia com o painel aberto.
  let dia = todayStr();
  setInterval(async () => {
    if (todayStr() === dia) return;
    dia = todayStr();
    await processRollover().catch((e) => console.error(e));
    tudo();
  }, 60000);
}

// ── GASTOS DO MÊS ───────────────────────────────────────────────────────────
let assinaturaMes = null;
function ouvirGastosDoMes() {
  const agora = new Date();
  const inicioMes = new Date(agora.getFullYear(), agora.getMonth(), 1);
  if (assinaturaMes) assinaturaMes();
  const q = query(collection(db, "transacoes"), where("data", ">=", Timestamp.fromDate(inicioMes)));
  assinaturaMes = onSnapshot(q, (snap) => {
    const lista = snap.docs.map((d) => d.data());
    const chave = chaveMes(agora);
    const r = resumoMes(lista, chave);
    const top = ranking(lista, chave).slice(0, 3);
    const mes = agora.toLocaleDateString("pt-BR", { month: "long" });
    $("gastos").innerHTML = `
      <div class="titulo-bloco"><h2>Gastos de ${mes}</h2><span>${r.qtd} compra${r.qtd === 1 ? "" : "s"}</span></div>
      <div class="gastos-total">${brl(r.total)}</div>
      <div class="gastos-sub">${r.mae ? `dos quais ${brl(r.mae)} no cartão da mãe` : "nada no cartão da mãe"}</div>
      ${top.length ? `<div class="gastos-cats">${top.map(({ categoria: c, valor: v }) => `<div class="gastos-cat"><i style="background:${corPara(c)}"></i><span>${esc(c)}</span><b>${brl(v)}</b></div>`).join("")}</div>` : ""}`;
  }, (e) => {
    console.error("Gastos:", e);
    $("gastos").innerHTML = '<p class="erro">Não consegui ler os gastos.</p>';
  });
}

// ── FUTEBOL ─────────────────────────────────────────────────────────────────
function ouvirFutebol() {
  const { pais, divisao, quantos } = FUTEBOL_RESUMO;
  const q = query(collection(db, "times"), where("pais", "==", pais), where("divisao", "==", divisao));
  onSnapshot(q, (snap) => {
    const times = snap.docs.map((d) => d.data())
      .sort((a, b) => (b.pontos || 0) - (a.pontos || 0) || (b.saldoGols || 0) - (a.saldoGols || 0))
      .slice(0, quantos);
    $("futebol").innerHTML = `
      <div class="titulo-bloco"><h2>${esc(pais)} · Série ${esc(divisao)}</h2><span>pontos</span></div>
      <div class="tabela">${times.map((t, i) => `
        <div class="time"><span class="pos">${i + 1}</span>${t.logo ? `<img src="${esc(t.logo)}" alt="">` : "<span></span>"}<span>${esc(t.nome)}</span><b>${t.pontos || 0}</b></div>`).join("")}
      </div>`;
  }, (e) => {
    console.error("Futebol:", e);
    $("futebol").innerHTML = '<p class="erro">Não consegui ler a tabela.</p>';
  });
}

// ── VALORANT NO INÍCIO: os primeiros da liga e o próximo jogo ──────────────
async function atualizarValorantInicio() {
  const el = $("valorant-inicio");
  try {
    const [classificacao, agenda] = await Promise.all([lerAba("Classificacao"), lerAba("ProximosJogos").catch(() => [])]);
    const times = ordenarValorant(timesDaClassificacao(classificacao)).slice(0, VALORANT_RESUMO.quantos);
    const prox = proximosJogos(agenda, new Date(), 1)[0];
    el.innerHTML = `
      <div class="titulo-bloco"><h2>Valorant · Geral</h2><span>pontos</span></div>
      <div class="tabela">${times.map((t, i) => `
        <div class="time"><span class="pos">${i + 1}</span>${t.logo ? `<img src="${esc(t.logo)}" alt="">` : "<span></span>"}<span>${esc(t.nome)}</span><b>${t.pontos}</b></div>`).join("")}
      </div>
      ${prox ? `<div class="valorant-prox">Próximo: <b>${esc(prox.a)} x ${esc(prox.b)}</b> · ${esc(quandoJogo(prox))}</div>` : ""}`;
  } catch (e) {
    console.error("Valorant:", e);
    if (!el.querySelector(".tabela")) el.innerHTML = '<p class="erro">Não consegui ler a liga de Valorant.</p>';
  }
}

// ── CASA NO INÍCIO: sobra do mês, cômodos e prioridades ────────────────────
const URGENCIA_ROTULO = { urgente: "Urgente", logo: "Logo", quando_der: "Quando der" };
let casaItens = null, casaErro = false, orcMes; // orcMes: undefined = carregando, null = mês sem orçamento

function renderCasaInicio() {
  const el = $("comodos");
  if (casaErro) { el.innerHTML = '<p class="erro">Não consegui ler as listas da casa.</p>'; return; }
  if (!casaItens) return;
  const sobra = orcMes === undefined ? undefined : sobraDoMes(orcMes);
  const sobraHtml = sobra === undefined ? ""
    : sobra === null ? '<span class="casa-sobra-aviso">Configure as Contas do mês</span>'
    : `<span class="casa-sobra ${sobra < 0 ? "neg" : ""}">Sobram ${brl(sobra)}</span>`;
  const titulo = `<div class="titulo-bloco"><h2>Casa</h2>${sobraHtml}</div>`;
  const prioridades = prioridadesCasa(casaItens, 3);
  if (!prioridades.length) { el.innerHTML = `${titulo}<p class="comodos-nada">Nada pendente na casa</p>`; return; }
  const comodos = pontuacaoComodos(casaItens).slice(0, 3);
  const { cabem } = comprasPossiveis(casaItens, sobra ?? null);
  const cabe = new Set(cabem.map((i) => i.id));
  el.innerHTML = `${titulo}
    ${comodos.length ? `<p class="casa-comodos-linha">${comodos.map((c) => `${esc(c.comodo)} <b>${c.abertos}</b>`).join(" · ")}</p>` : ""}
    <div class="casa-prioridades">${prioridades.map((i) => {
      const valor = Number(i.valorEstimado) > 0 ? Number(i.valorEstimado) : null;
      const extra = cabe.has(i.id) ? '<span class="casa-cabe">cabe no mês</span>'
        : valor ? `<span class="casa-estimado">~${brl(valor)}</span>` : "";
      return `<div class="casa-prioridade">
        <span class="casa-prioridade-titulo">${esc(i.titulo)}</span>
        <span class="casa-prioridade-meta">${i.urgencia ? `<span class="casa-selo ${i.urgencia}">${URGENCIA_ROTULO[i.urgencia]}</span>` : ""}${i.comodo ? `<span>${esc(i.comodo)}</span>` : ""}${extra}</span>
      </div>`;
    }).join("")}</div>`;
}

function ouvirOrcamentoDoMes() {
  const d = new Date();
  const id = `m-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return onSnapshot(doc(db, "orcamento", id), (snap) => {
    orcMes = snap.exists() ? snap.data() : null;
    renderCasaInicio();
  }, (e) => { console.error("Orçamento:", e); orcMes = null; renderCasaInicio(); });
}

// ── INÍCIO ──────────────────────────────────────────────────────────────────
definirPedidoDeLogin(pedirLogin); // antes de iniciarTarefas, que também entra no Firebase
vigiarVersao({ podeRecarregar: () => vistaAtual === "inicio" && !folhaAberta() });
iniciarTarefas();
entrar().then(() => {
  iniciarCasa({ aoMudar: ({ itens, erro }) => { casaItens = itens; casaErro = !!erro; renderCasaInicio(); if (itens) financasItens(itens); } });
  let pararOrcamento = ouvirOrcamentoDoMes();
  ouvirGastosDoMes();
  ouvirFutebol();
  atualizarValorantInicio();
  setInterval(atualizarValorantInicio, 5 * 60 * 1000);
  vigiarHistorico(); // foto diária da tabela pros gráficos do Futebol
  abrirPeloHash();
  window.addEventListener("hashchange", abrirPeloHash);
  // Mês novo com o painel aberto: troca a consulta.
  let mes = new Date().getMonth();
  setInterval(() => { if (new Date().getMonth() !== mes) { mes = new Date().getMonth(); ouvirGastosDoMes(); pararOrcamento(); pararOrcamento = ouvirOrcamentoDoMes(); } }, 60000);
}).catch((e) => console.error("Login:", e));
