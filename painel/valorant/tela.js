// Aba Valorant (nativa): Tabela (sua liga, aba Classificacao), Ano 2026
// (resumo do VCT de verdade, abas Temporada2026/Eventos2026) e Títulos
// (campeões da sua liga, aba Campeoes). Lê a planilha VALORANT ao abrir e a
// cada 5 minutos enquanto a aba está na tela.
import { lerAba } from "./dados.js";
import {
  REGIOES, NOME_REGIAO, timesDaClassificacao, ordenarValorant, daRegiao, destaquesValorant, sinal,
  proximosJogos, anoPorTime, campanhas, campeoesDoAno, titulosDaLiga,
} from "./logica.js";
import { esc } from "../util.js";
import { abrirFolha } from "../folha.js";

const $ = (id) => document.getElementById(id);
const CHAVE_REGIAO = "valorantRegiao";
const ATUALIZAR_MIN = 5;

const estado = { times: null, jogos: [], ano: null, campanhas: [], titulos: null, erro: false, erroAno: false, lidoEm: 0 };
let visivel = false;
let subAba = "tabela";
let regiao = localStorage.getItem(CHAVE_REGIAO) || "TODOS";
let lendo = false;

async function carregar() {
  if (lendo) return;
  lendo = true;
  try {
    const [classif, prox] = await Promise.all([lerAba("Classificacao"), lerAba("ProximosJogos").catch(() => [])]);
    estado.times = timesDaClassificacao(classif);
    estado.jogos = proximosJogos(prox);
    estado.erro = false;
  } catch (e) { console.error("Valorant:", e); estado.erro = true; }
  try {
    const [temp, ev] = await Promise.all([lerAba("Temporada2026"), lerAba("Eventos2026")]);
    estado.ano = anoPorTime(temp);
    estado.campanhas = campanhas(ev);
    estado.erroAno = false;
  } catch (e) { console.error("Valorant 2026:", e); estado.erroAno = true; }
  // A aba Campeoes só existe depois do primeiro "Encerrar temporada".
  estado.titulos = await lerAba("Campeoes").then(titulosDaLiga).catch(() => []);
  estado.lidoEm = Date.now();
  lendo = false;
  render();
}

setInterval(() => { if (visivel) carregar(); }, ATUALIZAR_MIN * 60 * 1000);

export function valorantVisivel(sim) {
  visivel = sim;
  if (!sim) return;
  render();
  if (Date.now() - estado.lidoEm > 60 * 1000) carregar();
}

// ── partes ──────────────────────────────────────────────────────────────────
const logo = (url, classe = "vl-logo") => (url ? `<img class="${classe}" src="${esc(url)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : `<span class="${classe}"></span>`);
const logoDe = (nome) => logo((estado.times || []).find((t) => t.nome.toLowerCase() === String(nome).toLowerCase())?.logo);

function chipsHtml(lista, atual, acao) {
  const chips = ["TODOS", ...REGIOES].map((r) => {
    const n = r === "TODOS" ? lista.length : lista.filter((t) => t.regiao === r).length;
    return `<button class="fb-chip ${atual === r ? "ativo" : ""}" onclick="valorant.${acao}('${r}')">${r === "TODOS" ? "Todos" : NOME_REGIAO[r]} <small>${n}</small></button>`;
  });
  return `<div class="fb-chips">${chips.join("")}</div>`;
}

function tabelaHtml(times) {
  if (!times.length) return '<p class="fb-vazio">Nenhum time nesta região.</p>';
  const ordem = ordenarValorant(times);
  return `<div class="vl-tabela">
    <div class="vl-cab"><span>#</span><span>Time</span><span class="fb-c">P</span><span class="fb-c">J</span>
      <span class="fb-c fb-x">V</span><span class="fb-c fb-x">D</span><span class="fb-c">SM</span><span class="fb-c">%</span><span class="fb-c fb-x">Último</span></div>
    ${ordem.map((t, i) => `<button class="vl-linha" onclick="valorant.time('${esc(t.nome)}')">
      <span class="fb-pos ${i === 0 ? "lider" : ""}">${i + 1}</span>
      <span class="fb-time">${logo(t.logo)}<span class="fb-nome">${esc(t.nome)}</span>${regiao === "TODOS" ? `<small class="vl-reg">${esc(NOME_REGIAO[t.regiao] || t.regiao)}</small>` : ""}</span>
      <b class="fb-c">${t.pontos}</b><span class="fb-c">${t.jogos}</span>
      <span class="fb-c fb-x">${t.vitorias}</span><span class="fb-c fb-x">${t.derrotas}</span>
      <span class="fb-c ${t.saldo > 0 ? "vl-pos" : t.saldo < 0 ? "vl-neg" : ""}">${sinal(t.saldo)}</span><span class="fb-c fb-pct">${t.aproveitamento}%</span>
      <span class="fb-c fb-x fb-placar">${esc(t.ultimo)}</span>
    </button>`).join("")}
  </div>`;
}

function destaquesHtml(times) {
  const d = destaquesValorant(times);
  if (!d.length) return "";
  return `<section class="bloco fb-destaques"><div class="titulo-bloco"><h2>Destaques</h2></div>
    <div class="fb-dest-grade">${d.map((x) => `<button class="fb-dest" onclick="valorant.time('${esc(x.time.nome)}')">
      <span class="fb-dest-rotulo">${esc(x.rotulo)}</span>${logo(x.time.logo, "fb-dest-escudo")}
      <b>${esc(x.valor)}</b><span class="fb-dest-time">${esc(x.time.nome)}</span></button>`).join("")}</div></section>`;
}

function jogosHtml() {
  if (!estado.jogos.length) return "";
  const dia = (d) => d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "");
  return `<section class="bloco"><div class="titulo-bloco"><h2>Próximos jogos</h2><span>${estado.jogos.length}</span></div>
    <div class="vl-jogos">${estado.jogos.map((j) => `<div class="vl-jogo">
      <span class="vl-quando">${esc(dia(j.data))}${j.hora ? ` · ${esc(j.hora)}` : ""}</span>
      <span class="vl-lado">${logoDe(j.a)}<span>${esc(j.a)}</span></span><span class="vl-x">x</span>
      <span class="vl-lado">${logoDe(j.b)}<span>${esc(j.b)}</span></span></div>`).join("")}</div></section>`;
}

function tabelaAbaHtml() {
  const times = daRegiao(estado.times, regiao);
  const titulo = regiao === "TODOS" ? "Geral" : NOME_REGIAO[regiao];
  return `${chipsHtml(estado.times, regiao, "regiao")}
    <div class="fb-principal">
      <section class="bloco fb-tabela-bloco"><div class="titulo-bloco"><h2>${esc(titulo)}</h2><span>${times.length} times</span></div>${tabelaHtml(times)}</section>
      <div class="vl-lado-dir">${destaquesHtml(times)}${jogosHtml()}</div>
    </div>`;
}

function anoAbaHtml() {
  if (estado.erroAno) return '<div class="bloco"><p class="erro">Não consegui ler as abas Temporada2026 e Eventos2026.</p></div>';
  if (!estado.ano) return '<div class="bloco"><p class="carregando">Carregando 2026…</p></div>';
  const times = daRegiao(estado.ano, regiao);
  const campeoes = campeoesDoAno(estado.campanhas);
  const linhas = times.map((t, i) => `<button class="vl-ano-linha" onclick="valorant.time('${esc(t.nome)}')">
      <span class="fb-pos">${i + 1}</span>
      <span class="fb-time">${logoDe(t.nome)}<span class="fb-nome">${esc(t.nome)}</span></span>
      <b class="fb-c">${t.titulos ? `🏆 ${t.titulos}` : "–"}</b><span class="fb-c">${t.jogos}</span>
      <span class="fb-c fb-x">${t.vitorias}-${t.derrotas}</span><span class="fb-c fb-pct">${t.aproveitamento}%</span>
      <span class="fb-c fb-x">${sinal(t.saldo)}</span></button>`).join("");
  return `${chipsHtml(estado.ano, regiao, "regiao")}
    <div class="fb-principal">
      <section class="bloco fb-tabela-bloco"><div class="titulo-bloco"><h2>Seus times em 2026</h2><span>todos os campeonatos</span></div>
        <div class="vl-tabela"><div class="vl-ano-cab"><span>#</span><span>Time</span><span class="fb-c">Títulos</span><span class="fb-c">J</span>
          <span class="fb-c fb-x">V-D</span><span class="fb-c">%</span><span class="fb-c fb-x">Mapas</span></div>${linhas}</div>
        <p class="vl-nota">Títulos contam qualificatórias. Toque num time para ver cada campeonato.</p></section>
      <section class="bloco"><div class="titulo-bloco"><h2>🏆 Campeões do VCT 2026</h2><span>${campeoes.length}</span></div>
        ${campeoes.length ? `<div class="vl-campeoes">${campeoes.map((c) => `<div class="vl-campeao">${logoDe(c.campeao)}
          <div><b>${esc(c.campeao)}</b><span>${esc(c.evento)}</span>${c.vice ? `<small>Vice: ${esc(c.vice)}</small>` : ""}</div></div>`).join("")}</div>`
          : '<p class="fb-vazio">Nenhum campeão do VCT entre seus times.</p>'}</section>
    </div>`;
}

function titulosAbaHtml() {
  const lista = estado.titulos || [];
  if (!lista.length) {
    return `<section class="bloco"><div class="titulo-bloco"><h2>🏆 Campeões da sua liga</h2></div>
      <p class="fb-vazio">Ainda sem temporadas encerradas. Quando você encerrar a temporada, entram aqui o campeão geral e o de cada região.</p></section>`;
  }
  return `<section class="bloco"><div class="titulo-bloco"><h2>🏆 Campeões da sua liga</h2><span>${lista.length} temporadas</span></div>
    ${lista.map((s) => `<div class="tt-temporada vl-temporada"><h3>${esc(s.temporada)}</h3>
      <div class="vl-campeoes">${s.campeoes.map((c) => `<div class="vl-campeao">${logoDe(c.campeao)}
        <div><b>${esc(c.campeao)}</b><span>${esc(c.liga === "GERAL" ? "Campeão geral" : NOME_REGIAO[c.liga] || c.liga)}${c.pontos ? ` · ${esc(c.pontos)} pts` : ""}</span>${c.vice ? `<small>Vice: ${esc(c.vice)}</small>` : ""}</div></div>`).join("")}</div></div>`).join("")}
  </section>`;
}

export function render() {
  const raiz = $("valorant-raiz");
  if (!raiz || !visivel) return;
  let corpo;
  if (estado.erro && !estado.times) corpo = '<div class="bloco"><p class="erro">Não consegui ler a planilha VALORANT.</p></div>';
  else if (!estado.times) corpo = '<div class="bloco"><p class="carregando">Carregando tabela…</p></div>';
  else corpo = subAba === "tabela" ? tabelaAbaHtml() : subAba === "ano" ? anoAbaHtml() : titulosAbaHtml();
  const aba = (id, nome) => `<button role="tab" class="${subAba === id ? "ativo" : ""}" onclick="valorant.subAba('${id}')">${nome}</button>`;
  raiz.innerHTML = `<div class="fb vl">
    <div class="fn-acoes"><div class="fn-subabas" role="tablist">${aba("tabela", "Tabela")}${aba("ano", "Ano 2026")}${aba("titulos", "Títulos")}</div></div>
    ${corpo}
  </div>`;
}

// ── folha do time ───────────────────────────────────────────────────────────
function folhaTime(nome) {
  const chave = nome.toLowerCase();
  const t = (estado.times || []).find((x) => x.nome.toLowerCase() === chave);
  const a = (estado.ano || []).find((x) => x.nome.toLowerCase() === chave);
  const camps = estado.campanhas.filter((c) => c.time.toLowerCase() === chave);
  const pos = t ? ordenarValorant(daRegiao(estado.times, t.regiao)).findIndex((x) => x.nome === t.nome) + 1 : 0;
  const linha = (r, v) => `<div class="fb-ficha-linha"><span>${r}</span><b>${esc(v)}</b></div>`;
  abrirFolha(`<div class="fb-ficha-topo">${logo(t?.logo, "fb-ficha-escudo")}<div><h3>${esc(nome)}</h3>
      <p class="lg-sub">${esc(NOME_REGIAO[t?.regiao || a?.regiao] || "")}${pos ? ` · ${pos}º na região` : ""}</p></div></div>
    ${t ? `<h4 class="vl-sub">Na sua liga</h4><div class="fb-ficha">
      ${linha("Pontos", t.pontos)}${linha("Jogos", t.jogos)}${linha("Vitórias", t.vitorias)}${linha("Derrotas", t.derrotas)}
      ${linha("Saldo de mapas", sinal(t.saldo))}${linha("Aproveitamento", `${t.aproveitamento}%`)}${linha("Último jogo", t.ultimo || "—")}</div>` : ""}
    ${a ? `<h4 class="vl-sub">Em 2026, todos os campeonatos</h4><div class="fb-ficha">
      ${linha("Jogos", a.jogos)}${linha("Vitórias", `${a.vitorias} (${a.aproveitamento}%)`)}${linha("Mapas", `${a.mapasGanhos}-${a.mapasPerdidos}`)}${linha("Títulos", a.titulos)}</div>` : ""}
    ${camps.length ? `<div class="vl-camps">${camps.map((c) => `<div class="vl-camp ${/^campe/i.test(c.resultado) ? "ouro" : /^vice/i.test(c.resultado) ? "prata" : ""}">
      <div><b>${esc(c.evento)}</b><span>${esc(c.inicio)} a ${esc(c.fim)} · ${c.vitorias}-${c.derrotas}</span></div>
      <em>${esc(c.resultado.replace(" estimado", ""))}</em></div>`).join("")}</div>` : ""}
    <div class="lg-acoes"><button class="lg-secundario" onclick="folha.fechar()">Fechar</button></div>`);
}

window.valorant = {
  subAba(v) { subAba = v; render(); $("vista-valorant")?.scrollTo?.(0, 0); },
  regiao(r) { regiao = r; localStorage.setItem(CHAVE_REGIAO, r); render(); },
  time: folhaTime,
};
