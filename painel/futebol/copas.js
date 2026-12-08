// Sub-aba Copas: Libertadores e Sul-Americana. Fase de grupos (tabela + jogos
// por rodada) e, quando os grupos acabam, a chave (quartas → final única).
import { ganchos, render } from "./tela.js";
import { estado } from "./estado.js";
import { gruposDaCopa } from "./logica.js";
import { chaveHtml, COPAS } from "./matamata.js";
import { esc } from "../util.js";

let copa = "libertadores";

const val = (v) => (v === undefined || v === null || v === "" ? "–" : esc(v));

function escudo(nome, logos) {
  return logos[nome] ? `<img src="${esc(logos[nome])}" alt="" loading="lazy">` : '<span class="mm-sem"></span>';
}

// Classificados até agora: 2 primeiros de cada grupo + 2 melhores 3º.
function terceirosQuePassam(grupos) {
  const ord = (a, b) => b.pontos - a.pontos || b.saldo - a.saldo || b.golsMarcados - a.golsMarcados;
  return new Set(grupos.map((g) => g.tabela[2]).filter(Boolean).sort(ord).slice(0, 2).map((t) => t.nome));
}

function grupoHtml(g, logos, terceiros) {
  const linhas = g.tabela.map((t, i) => {
    const passa = i < 2 || (i === 2 && terceiros.has(t.nome));
    return `<tr class="${passa ? "cp-passa" : ""}"><td>${i + 1}</td>
      <td class="cp-time">${escudo(t.nome, logos)}<span>${esc(t.nome)}</span></td>
      <td><b>${t.pontos}</b></td><td>${t.jogos}</td><td>${t.vitorias}</td><td>${t.empates}</td><td>${t.derrotas}</td><td>${t.saldo > 0 ? "+" : ""}${t.saldo}</td></tr>`;
  }).join("");
  const rodadas = g.rodadas.map((r) => `<div class="cp-rodada"><span class="cp-rodada-n">${r.rodada}ª</span>
      ${r.jogos.map((j) => `<div class="cp-jogo ${j.jogou1 && j.jogou2 ? "fechado" : ""}">
        <span class="cp-j1">${esc(j.time1)}</span><b>${j.jogou1 ? val(j.gols1) : "–"}</b><i>×</i><b>${j.jogou2 ? val(j.gols2) : "–"}</b><span class="cp-j2">${esc(j.time2)}</span>
      </div>`).join("")}</div>`).join("");
  return `<section class="bloco cp-grupo"><div class="titulo-bloco"><h2>Grupo ${esc(g.grupo)}</h2></div>
    <table class="cp-tabela"><thead><tr><th>#</th><th>Time</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr></thead><tbody>${linhas}</tbody></table>
    <div class="cp-rodadas">${rodadas}</div></section>`;
}

ganchos.copas = () => {
  const logos = {};
  (estado.times || []).forEach((t) => { if (t.logo) logos[t.nome] = t.logo; });
  const grupos = gruposDaCopa(estado.confrontos || [], copa);
  const chips = `<div class="fb-chips">${Object.entries(COPAS).map(([k, r]) => `<button class="fb-chip ${k === copa ? "ativo" : ""}" onclick="futebol.copa('${k}')">${r}</button>`).join("")}</div>`;
  if (!grupos.length) return `${chips}<section class="bloco"><p class="fb-vazio">A ${esc(COPAS[copa])} ainda não foi sorteada. Ela sai sozinha ao encerrar a temporada.</p></section>`;
  const terceiros = terceirosQuePassam(grupos);
  const mata = chaveHtml(copa, '<p class="fb-vazio">O mata-mata (quartas e semi em ida e volta, final em jogo único) é montado quando todos os jogos dos grupos acabarem.</p>');
  return `${chips}
    <p class="mm-info">Passam os 2 primeiros de cada grupo e os 2 melhores terceiros (em verde).</p>
    <div class="cp-grupos">${grupos.map((g) => grupoHtml(g, logos, terceiros)).join("")}</div>
    <section class="bloco mm"><div class="titulo-bloco"><h2>${esc(COPAS[copa])} — mata-mata</h2></div>${mata}</section>`;
};

window.futebol = Object.assign(window.futebol || {}, {
  copa(c) { copa = c; render(); },
});
