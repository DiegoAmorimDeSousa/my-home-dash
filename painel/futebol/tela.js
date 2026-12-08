// Aba Futebol (nativa): Tabela (divisões, classificação, destaques, gráficos)
// e Mata-mata; "Gerenciar" abre as ações raras numa folha.
import { estado } from "./estado.js";
import { ouvirTimes, ouvirMatamata, ouvirTemporadas, ouvirCampeoes, salvarCampeoes, ouvirCarreira } from "./dados.js";
import { ordenarTabela, zona, destaques, campeoesDaChave, juntarCampeoes, diaLocal } from "./logica.js";
import { divisoesDe, contagem, LIMITE_DIVISAO } from "./divisoes.js";
import { codigoDoTime, codigoParaEmoji } from "./paises.js";
import { fotografarSePreciso } from "./historico.js";
import { esc } from "../util.js";
import { abrirFolha, avisar } from "../folha.js";

const $ = (id) => document.getElementById(id);
const CHAVE_DIVISAO = "futebolDivisao";
const GRUPOS = ["Brasil", "Mundo"];

let iniciado = false;
let visivel = false;
let subAba = "tabela";
let divisao = (() => {
  try { return JSON.parse(localStorage.getItem(CHAVE_DIVISAO)) || { pais: "Brasil", div: "A" }; }
  catch { return { pais: "Brasil", div: "A" }; }
})();

export const ganchos = { graficos: () => "", matamata: () => "", copas: () => "", titulos: () => "", gerenciar: null, editarTime: null };

export function iniciarFutebolAba() {
  if (iniciado) return;
  iniciado = true;
  const falhou = (e) => { console.error("Futebol:", e); estado.erro = true; render(); };
  ouvirTimes((l, parcial) => { estado.times = l; estado.parcial = parcial; estado.erro = false; render(); }, falhou);
  ouvirMatamata((l) => { estado.confrontos = l; guardarCampeoes(); render(); }, falhou);
  ouvirTemporadas((l) => { estado.temporadas = l; registrarViradaSePreciso(); render(); }, console.error);
  ouvirCarreira((c) => { estado.carreira = c; carreiraLida = true; registrarViradaSePreciso(); render(); }, (e) => console.error("Carreira do futebol:", e));
  ouvirCampeoes((l) => { estado.campeoes = l; estado.erroCampeoes = false; guardarCampeoes(); render(); },
    (e) => { console.error("Campeões do futebol:", e); estado.erroCampeoes = true; render(); });
}

// Temporada encerrada no Apps Script que a carreira ainda não registrou: tira a
// foto agora (1 vez por temporada neste aparelho) pra gravar a virada.
let carreiraLida = false;
const CHAVE_VIRADA = "futebolViradaForcada";
function registrarViradaSePreciso() {
  if (!carreiraLida || !estado.temporadas) return;
  const oficiais = estado.temporadas.length, salvas = estado.carreira?.temporadas?.length || 0;
  if (oficiais <= salvas || Number(localStorage.getItem(CHAVE_VIRADA)) >= oficiais) return;
  localStorage.setItem(CHAVE_VIRADA, String(oficiais));
  fotografarSePreciso({ forcar: true }).catch((e) => console.error("Virada do futebol:", e));
}

// Títulos da chave atual + os salvos (novos primeiro). Sem permissão de salvar,
// ainda mostra o da chave atual.
export function listaDeCampeoes() {
  const atuais = campeoesDaChave(estado.confrontos || []);
  return juntarCampeoes(estado.campeoes || [], atuais, diaLocal(new Date()));
}

let salvando = false;
function guardarCampeoes() {
  if (salvando || !estado.confrontos || !estado.campeoes || estado.erroCampeoes) return;
  const { lista, novos } = listaDeCampeoes();
  if (!novos.length) return;
  salvando = true;
  salvarCampeoes(lista).catch((e) => console.error("Salvar campeões:", e)).finally(() => { salvando = false; });
}

export function futebolVisivel(sim) {
  visivel = sim;
  if (sim) { iniciarFutebolAba(); render(); }
}

export const divisaoAtual = () => divisao;
export const subAbaAtual = () => subAba;
export function timesDaDivisao() {
  const lista = estado.times || [];
  return divisao.pais === "Todos" ? lista : lista.filter((t) => t.pais === divisao.pais && t.divisao === divisao.div);
}

// ── partes ──────────────────────────────────────────────────────────────────
export function bandeiraHtml(t) {
  const cod = codigoDoTime(t);
  if (!cod) return '<span class="fb-bandeira" title="País não definido">🌍</span>';
  return `<img class="fb-bandeira" src="https://flagcdn.com/w40/${esc(cod)}.png" alt="${esc(cod)}" loading="lazy" onerror="this.replaceWith(document.createTextNode('${codigoParaEmoji(cod)}'))">`;
}
export const escudoHtml = (t, classe = "fb-escudo") => (t?.logo ? `<img class="${classe}" src="${esc(t.logo)}" alt="" loading="lazy">` : `<span class="${classe}"></span>`);

function chipsHtml() {
  const lista = estado.times || [];
  const chips = GRUPOS.flatMap((pais) => divisoesDe(lista, pais).map((div) => {
    const ativo = divisao.pais === pais && divisao.div === div;
    const n = contagem(lista, pais, div);
    return `<button class="fb-chip ${ativo ? "ativo" : ""} ${n > LIMITE_DIVISAO ? "acima" : ""}" onclick="futebol.divisao('${pais}','${div}')">${pais} ${div} <small>${n}</small></button>`;
  }));
  chips.push(`<button class="fb-chip ${divisao.pais === "Todos" ? "ativo" : ""}" onclick="futebol.divisao('Todos','')">Todos <small>${lista.length}</small></button>`);
  return `<div class="fb-chips">${chips.join("")}</div>`;
}

function setaHtml(t, pos) {
  if (t.tendencia === "sobe") { const d = (t.posicaoAnterior || pos) - pos; return `<span class="fb-seta sobe">▲${d > 0 ? d : ""}</span>`; }
  if (t.tendencia === "desce") { const d = pos - (t.posicaoAnterior || pos); return `<span class="fb-seta desce">▼${d > 0 ? d : ""}</span>`; }
  return (t.jogos || 0) > 0 ? '<span class="fb-seta">•</span>' : '<span class="fb-seta"></span>';
}

const num = (v) => Number(v) || 0;
const pct = (v) => `${String(num(v)).replace(".", ",")}%`;

function tabelaHtml(times) {
  if (!times.length) return '<p class="fb-vazio">Nenhum time nesta divisão ainda.</p>';
  const ordem = ordenarTabela(times);
  const linhas = ordem.map((t, i) => {
    const pos = i + 1;
    return `<button class="fb-linha" onclick="futebol.time('${esc(t.slug)}')">
      <span class="fb-pos ${zona(pos, ordem.length)}">${pos}</span>${setaHtml(t, pos)}
      <span class="fb-time">${bandeiraHtml(t)}${escudoHtml(t)}<span class="fb-nome">${esc(t.nome)}</span></span>
      <b class="fb-c">${num(t.pontos)}</b><span class="fb-c">${num(t.jogos)}</span>
      <span class="fb-c fb-x">${num(t.vitorias)}</span><span class="fb-c fb-x">${num(t.empates)}</span><span class="fb-c fb-x">${num(t.derrotas)}</span>
      <span class="fb-c">${num(t.saldoGols)}</span><span class="fb-c fb-pct">${pct(t.aproveitamento)}</span>
      <span class="fb-c fb-x fb-placar">${esc(t.ultimoPlacar || "")}</span>
    </button>`;
  }).join("");
  return `<div class="fb-tabela">
    <div class="fb-cab"><span>#</span><span class="fb-seta"></span><span>Time</span><span class="fb-c">P</span><span class="fb-c">J</span>
      <span class="fb-c fb-x">V</span><span class="fb-c fb-x">E</span><span class="fb-c fb-x">D</span>
      <span class="fb-c">SG</span><span class="fb-c">%</span><span class="fb-c fb-x">Último</span></div>
    ${linhas}
  </div>`;
}

function destaquesHtml(times) {
  const d = destaques(times);
  if (!d.length) return '<section class="bloco fb-destaques"><div class="titulo-bloco"><h2>Destaques</h2></div><p class="fb-vazio">Ainda sem jogos nesta divisão.</p></section>';
  return `<section class="bloco fb-destaques"><div class="titulo-bloco"><h2>Destaques</h2></div>
    <div class="fb-dest-grade">${d.map((x) => `<button class="fb-dest" onclick="futebol.time('${esc(x.time.slug)}')">
      <span class="fb-dest-rotulo">${esc(x.rotulo)}</span>
      ${escudoHtml(x.time, "fb-dest-escudo")}
      <b>${x.pct ? pct(x.valor) : x.valor}</b><span class="fb-dest-time">${esc(x.time.nome)}</span>
    </button>`).join("")}</div></section>`;
}

function tabelaAbaHtml() {
  const times = timesDaDivisao();
  const titulo = divisao.pais === "Todos" ? "Todos os times" : `${divisao.pais} · Divisão ${divisao.div}`;
  return `${chipsHtml()}
    <div class="fb-principal">
      <section class="bloco fb-tabela-bloco"><div class="titulo-bloco"><h2>${esc(titulo)}</h2><span>${times.length} times</span></div>${tabelaHtml(times)}</section>
      ${destaquesHtml(times)}
    </div>
    ${ganchos.graficos(times)}`;
}

export function render() {
  const raiz = $("futebol-raiz");
  if (!raiz || !visivel) return;
  let corpo;
  if (estado.erro) corpo = '<div class="bloco"><p class="erro">Não consegui ler o futebol.</p></div>';
  else if (!estado.times) corpo = '<div class="bloco"><p class="carregando">Carregando tabela…</p></div>';
  else corpo = (estado.parcial ? '<p class="fb-parcial">Sem conexão com o servidor: mostrando o que estava salvo no aparelho (pode faltar time).</p>' : "")
    + (subAba === "tabela" ? tabelaAbaHtml() : subAba === "titulos" ? ganchos.titulos() : subAba === "copas" ? ganchos.copas() : ganchos.matamata());
  raiz.innerHTML = `<div class="fb">
    <div class="fn-acoes">
      <div class="fn-subabas" role="tablist">
        <button role="tab" class="${subAba === "tabela" ? "ativo" : ""}" onclick="futebol.subAba('tabela')">Tabela</button>
        <button role="tab" class="${subAba === "matamata" ? "ativo" : ""}" onclick="futebol.subAba('matamata')">Mata-mata</button>
        <button role="tab" class="${subAba === "copas" ? "ativo" : ""}" onclick="futebol.subAba('copas')">Copas</button>
        <button role="tab" class="${subAba === "titulos" ? "ativo" : ""}" onclick="futebol.subAba('titulos')">Títulos</button>
      </div>
      <button class="fb-gerenciar" onclick="futebol.gerenciar()">⚙ Gerenciar</button>
    </div>
    ${corpo}
  </div>`;
}

// ── folha do time ───────────────────────────────────────────────────────────
function folhaTime(slug) {
  const t = (estado.times || []).find((x) => x.slug === slug);
  if (!t) return;
  const ordem = ordenarTabela((estado.times || []).filter((x) => x.pais === t.pais && x.divisao === t.divisao));
  const pos = ordem.findIndex((x) => x.slug === slug) + 1;
  const linha = (r, v) => `<div class="fb-ficha-linha"><span>${r}</span><b>${v}</b></div>`;
  abrirFolha(`<div class="fb-ficha-topo">${escudoHtml(t, "fb-ficha-escudo")}<div><h3>${esc(t.nome)}</h3>
      <p class="lg-sub">${bandeiraHtml(t)} ${esc(t.pais)} · Divisão ${esc(t.divisao)} · ${pos}º lugar</p></div></div>
    <div class="fb-ficha">
      ${linha("Pontos", num(t.pontos))}${linha("Jogos", num(t.jogos))}${linha("Vitórias", num(t.vitorias))}
      ${linha("Empates", num(t.empates))}${linha("Derrotas", num(t.derrotas))}${linha("Gols marcados", num(t.golsMarcados))}
      ${linha("Gols sofridos", num(t.golsSofridos))}${linha("Saldo", num(t.saldoGols))}${linha("Aproveitamento", pct(t.aproveitamento))}
      ${linha("Último placar", esc(t.ultimoPlacar || "—"))}
    </div>
    <div class="lg-acoes"><button class="lg-secundario" onclick="folha.fechar()">Fechar</button>
      <button class="lg-principal" onclick="futebol.editarTime('${esc(slug)}')">Editar time</button></div>`);
}

window.futebol = Object.assign(window.futebol || {}, {
  subAba(v) { subAba = v; render(); $("vista-futebol")?.scrollTo?.(0, 0); },
  divisao(pais, div) {
    divisao = { pais, div };
    localStorage.setItem(CHAVE_DIVISAO, JSON.stringify(divisao));
    render();
  },
  time: folhaTime,
  editarTime(slug) { if (ganchos.editarTime) ganchos.editarTime(slug); else avisar({ titulo: "Em breve", texto: "Edição de time ainda não está pronta." }); },
  gerenciar() { if (ganchos.gerenciar) ganchos.gerenciar(); else avisar({ titulo: "Em breve", texto: "Gerenciar ainda não está pronto." }); },
});
