// Gráficos da sub-aba Tabela (SVG/CSS próprios, sem biblioteca):
// ataque × defesa, vitórias/empates/derrotas e evolução da posição.
import { ganchos, render, divisaoAtual } from "./tela.js";
import { lerHistorico } from "./dados.js";
import { ordenarTabela, evolucao } from "./logica.js";
import { esc } from "../util.js";

const CORES = ["#5ee0b0", "#c49bff", "#7cc4ff", "#ffb547", "#ff6f7d", "#eef0ff"];
const num = (v) => Number(v) || 0;
const ddmm = (dia) => { const [, m, d] = dia.split("-"); return `${d}/${m}`; };

let historico = null;      // null = não lido; { fotos } | { erro: true }
let lidoEm = 0;
let lendo = false;
let escolhido = null;      // slug do time extra na evolução

function carregarHistorico() {
  if (lendo || (historico && Date.now() - lidoEm < 60 * 60 * 1000)) return;
  lendo = true;
  lerHistorico(60)
    .then((fotos) => { historico = { fotos }; })
    .catch((e) => { console.error("Histórico do futebol:", e); historico = { erro: true }; })
    .finally(() => { lendo = false; lidoEm = Date.now(); render(); });
}

// ── 1. Ataque × defesa ──
function dispersaoHtml(times) {
  const W = 640, H = 380, M = { e: 46, d: 18, t: 18, b: 40 };
  const xs = times.map((t) => num(t.golsMarcados)), ys = times.map((t) => num(t.golsSofridos));
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const px = (v) => M.e + ((v - x0) / (x1 - x0 || 1)) * (W - M.e - M.d);
  const py = (v) => M.t + ((v - y0) / (y1 - y0 || 1)) * (H - M.t - M.b); // menos gols sofridos em cima
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
  const tam = times.length > 40 ? 14 : 22;
  const pontos = ordenarTabela(times).reverse().map((t) => {
    const x = px(num(t.golsMarcados)) - tam / 2, y = py(num(t.golsSofridos)) - tam / 2;
    const titulo = `<title>${esc(t.nome)}: ${num(t.golsMarcados)} marcados, ${num(t.golsSofridos)} sofridos</title>`;
    return t.logo
      ? `<image href="${esc(t.logo)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${tam}" height="${tam}">${titulo}</image>`
      : `<circle cx="${(x + tam / 2).toFixed(1)}" cy="${(y + tam / 2).toFixed(1)}" r="${tam / 3}" fill="#7cc4ff">${titulo}</circle>`;
  }).join("");
  return `<section class="bloco fb-graf">
    <div class="titulo-bloco"><h2>Ataque × defesa</h2><span>melhores no canto de cima à direita</span></div>
    <svg class="fb-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gols marcados por gols sofridos">
      <line class="fb-eixo" x1="${M.e}" y1="${H - M.b}" x2="${W - M.d}" y2="${H - M.b}"/>
      <line class="fb-eixo" x1="${M.e}" y1="${M.t}" x2="${M.e}" y2="${H - M.b}"/>
      <line class="fb-media" x1="${px(mx).toFixed(1)}" y1="${M.t}" x2="${px(mx).toFixed(1)}" y2="${H - M.b}"/>
      <line class="fb-media" x1="${M.e}" y1="${py(my).toFixed(1)}" x2="${W - M.d}" y2="${py(my).toFixed(1)}"/>
      <text class="fb-rot" x="${M.e}" y="${H - 12}">${x0}</text><text class="fb-rot" x="${W - M.d}" y="${H - 12}" text-anchor="end">${x1} gols marcados →</text>
      <text class="fb-rot" x="${M.e - 6}" y="${M.t + 10}" text-anchor="end">${y0}</text><text class="fb-rot" x="${M.e - 6}" y="${H - M.b}" text-anchor="end">${y1}</text>
      <text class="fb-rot" x="${M.e + 6}" y="${M.t + 12}">↑ sofreu menos</text>
      ${pontos}
    </svg>
  </section>`;
}

// ── 2. V/E/D ──
function vedHtml(times) {
  const todos = ordenarTabela(times);
  const ordem = todos.slice(0, 30); // em "Todos", só os 30 primeiros
  const max = Math.max(...ordem.map((t) => num(t.jogos))) || 1;
  const barra = (v, classe) => (v ? `<i class="${classe}" style="width:${((v / max) * 100).toFixed(2)}%" title="${v}"></i>` : "");
  return `<section class="bloco fb-graf fb-ved">
    <div class="titulo-bloco"><h2>Vitórias, empates e derrotas${todos.length > 30 ? " (30 primeiros)" : ""}</h2>
      <span class="fb-legenda"><i class="v"></i>V <i class="e"></i>E <i class="d"></i>D</span></div>
    ${ordem.map((t, i) => `<div class="fb-ved-linha">
      <span class="fb-ved-nome">${i + 1}. ${esc(t.nome)}</span>
      <span class="fb-ved-barra">${barra(num(t.vitorias), "v")}${barra(num(t.empates), "e")}${barra(num(t.derrotas), "d")}</span>
      <span class="fb-ved-num">${num(t.vitorias)}-${num(t.empates)}-${num(t.derrotas)}</span>
    </div>`).join("")}
  </section>`;
}

// ── 3. Evolução da posição ──
function evolucaoHtml(times) {
  const div = divisaoAtual();
  const cab = (extra = "") => `<div class="titulo-bloco"><h2>Evolução da posição</h2>${extra}</div>`;
  if (div.pais === "Todos") return `<section class="bloco fb-graf">${cab()}<p class="fb-vazio">Escolha uma divisão pra ver a evolução.</p></section>`;
  if (!historico) { carregarHistorico(); return `<section class="bloco fb-graf">${cab()}<p class="carregando">Carregando histórico…</p></section>`; }
  carregarHistorico(); // relê se ficou velho
  if (historico.erro) return `<section class="bloco fb-graf">${cab()}<p class="fb-vazio">O histórico ainda não pode ser lido (falta liberar "futebolHistorico" nas regras do Firestore).</p></section>`;
  const ev = evolucao(historico.fotos, div.pais, div.div);
  if (ev.dias.length < 2) {
    const desde = ev.dias.length ? ddmm(ev.dias[0]) : "hoje";
    return `<section class="bloco fb-graf">${cab()}<p class="fb-vazio">O histórico começou em ${desde}; o gráfico aparece a partir do 2º dia salvo.</p></section>`;
  }
  const ordem = ordenarTabela(times);
  const top = ordem.slice(0, 5).map((t) => t.slug);
  const extra = escolhido && !top.includes(escolhido) && ev.series[escolhido] ? escolhido : null;
  const slugs = [...top, ...(extra ? [extra] : [])].filter((s) => ev.series[s]);
  const W = 640, H = 300, M = { e: 34, d: 14, t: 14, b: 30 };
  const total = Math.max(ordem.length, ...Object.values(ev.series).flat().filter((v) => v !== null));
  const px = (i) => M.e + (i / (ev.dias.length - 1)) * (W - M.e - M.d);
  const py = (pos) => M.t + ((pos - 1) / (total - 1 || 1)) * (H - M.t - M.b);
  const nomeDe = (s) => (times.find((t) => t.slug === s) || {}).nome || s;
  const linhas = slugs.map((s, k) => {
    const cor = s === extra ? CORES[5] : CORES[k];
    const pts = ev.series[s].map((p, i) => (p === null ? null : `${px(i).toFixed(1)},${py(p).toFixed(1)}`));
    const trechos = []; let atual = [];
    pts.forEach((p) => { if (p) atual.push(p); else if (atual.length) { trechos.push(atual); atual = []; } });
    if (atual.length) trechos.push(atual);
    return trechos.map((tr) => `<polyline points="${tr.join(" ")}" fill="none" stroke="${cor}" stroke-width="${s === extra ? 3.5 : 2.5}" stroke-linejoin="round"/>`).join("")
      + ev.series[s].map((p, i) => (p === null ? "" : `<circle cx="${px(i).toFixed(1)}" cy="${py(p).toFixed(1)}" r="3" fill="${cor}"/>`)).join("");
  }).join("");
  const legenda = slugs.map((s, k) => `<span><i style="background:${s === extra ? CORES[5] : CORES[k]}"></i>${esc(nomeDe(s))}</span>`).join("");
  const opcoes = ordem.map((t) => `<option value="${esc(t.slug)}" ${t.slug === escolhido ? "selected" : ""}>${esc(t.nome)}</option>`).join("");
  return `<section class="bloco fb-graf">
    ${cab(`<select class="fn-select" aria-label="Ver também" onchange="futebol.escolherTime(this.value)"><option value="">+ ver outro time</option>${opcoes}</select>`)}
    <svg class="fb-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Posição na tabela ao longo dos dias">
      <line class="fb-eixo" x1="${M.e}" y1="${H - M.b}" x2="${W - M.d}" y2="${H - M.b}"/>
      <text class="fb-rot" x="${M.e - 6}" y="${py(1) + 4}" text-anchor="end">1º</text>
      <text class="fb-rot" x="${M.e - 6}" y="${py(total) + 4}" text-anchor="end">${total}º</text>
      <text class="fb-rot" x="${M.e}" y="${H - 8}">${ddmm(ev.dias[0])}</text>
      <text class="fb-rot" x="${W - M.d}" y="${H - 8}" text-anchor="end">${ddmm(ev.dias.at(-1))}</text>
      ${linhas}
    </svg>
    <div class="fb-legenda-linhas">${legenda}</div>
  </section>`;
}

ganchos.graficos = (times) => {
  const jogaram = times.filter((t) => num(t.jogos) > 0);
  if (!jogaram.length) return '<section class="bloco"><div class="titulo-bloco"><h2>Gráficos</h2></div><p class="fb-vazio">Ainda sem jogos nesta divisão.</p></section>';
  return `<div class="fb-graficos">
    <div class="fb-graf-col">${dispersaoHtml(jogaram)}${evolucaoHtml(times)}</div>
    ${vedHtml(jogaram)}
  </div>`;
};

window.futebol = Object.assign(window.futebol || {}, {
  escolherTime(slug) { escolhido = slug || null; render(); },
});

// só pra teste: injeta um histórico fictício
export function _definirHistorico(fotos) { historico = { fotos }; lidoEm = Date.now(); }
