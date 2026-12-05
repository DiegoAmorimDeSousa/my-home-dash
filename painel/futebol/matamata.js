// Sub-aba Mata-mata: chave em colunas (primeira fase → final), com rolagem
// horizontal, e o salão dos campeões.
import { ganchos, render, listaDeCampeoes } from "./tela.js";
import { estado } from "./estado.js";
import { chave } from "./logica.js";
import { esc } from "../util.js";

export const TORNEIOS = { brasil: "Brasil", mundo: "Mundo", geral: "Geral (todos)" };
let torneio = "brasil";
export const torneioAtual = () => torneio;

const ALTURA_CONFRONTO = 96; // px por confronto da primeira fase

function linhaTime(c, lado, logos) {
  const nome = lado === 1 ? c.time1 : c.bye ? "BYE" : c.time2;
  const vazio = !nome || nome === "BYE";
  const rotulo = nome || "Aguardando…";
  const venceu = !vazio && c.vencedor === nome;
  const val = (v) => (v === undefined || v === null || v === "" ? "-" : esc(v));
  const ida = lado === 1 ? c.ida1 : c.ida2, volta = lado === 1 ? c.volta1 : c.volta2;
  const logo = logos[rotulo];
  return `<div class="mm-time ${venceu ? "venceu" : ""} ${vazio ? "vazio" : ""}">
    ${logo ? `<img src="${esc(logo)}" alt="" loading="lazy">` : "<span class=\"mm-sem\"></span>"}
    <span class="mm-nome">${esc(rotulo)}</span>
    ${vazio ? "" : `<span class="mm-placar">${val(ida)}</span><span class="mm-placar">${val(volta)}</span>${c.empateAgregado ? `<span class="mm-placar agr">${lado === 1 ? c.agregado1 : c.agregado2}</span>` : ""}`}
  </div>`;
}

function chaveHtml() {
  const fases = chave(estado.confrontos || [], torneio);
  if (!fases.length) return `<p class="fb-vazio">Nenhum chaveamento ${esc(TORNEIOS[torneio])} gerado ainda. Use Gerenciar → Gerar chaveamento.</p>`;
  const logos = {};
  (estado.times || []).forEach((t) => { if (t.logo) logos[t.nome] = t.logo; });
  const altura = Math.max(fases[0].confrontos.length, 1) * ALTURA_CONFRONTO;
  const final = fases.find((f) => f.fase === "Final")?.confrontos[0];
  const campeao = final?.vencedor
    ? `<div class="mm-campeao">${logos[final.vencedor] ? `<img src="${esc(logos[final.vencedor])}" alt="">` : ""}<span>🏆 Campeão</span><b>${esc(final.vencedor)}</b></div>` : "";
  const participantes = new Set(fases[0].confrontos.flatMap((c) => [c.time1, c.time2]).filter(Boolean)).size;
  return `<p class="mm-info">${participantes} times · ${fases.length} fases · role para o lado →</p>
    <div class="mm-rolagem"><div class="mm-chave" style="--mm-h:${altura}px">
      ${fases.map((f) => `<div class="mm-fase">
        <div class="mm-fase-nome">${esc(f.fase)}</div>
        <div class="mm-coluna">${f.confrontos.map((c) => `<div class="mm-confronto">${linhaTime(c, 1, logos)}${linhaTime(c, 2, logos)}</div>`).join("")}</div>
      </div>`).join("")}
      ${campeao ? `<div class="mm-fase"><div class="mm-fase-nome">&nbsp;</div><div class="mm-coluna">${campeao}</div></div>` : ""}
    </div></div>`;
}

const dataBr = (dia) => (dia ? dia.split("-").reverse().join("/") : "");

function campeoesHtml() {
  const logos = {};
  (estado.times || []).forEach((t) => { if (t.logo) logos[t.nome] = t.logo; });
  const titulos = listaDeCampeoes().lista;
  const cards = titulos.map((c) => `<div class="mm-titulo">
      ${logos[c.campeao] ? `<img src="${esc(logos[c.campeao])}" alt="" loading="lazy">` : '<span class="mm-sem"></span>'}
      <div><span class="mm-titulo-torneio">🏆 Mata-mata ${esc(TORNEIOS[c.torneio] || c.torneio)}${c.em ? ` · ${esc(dataBr(c.em))}` : ""}</span>
        <b>${esc(c.campeao)}</b>${c.vice ? `<small>vice: ${esc(c.vice)}</small>` : ""}</div>
    </div>`);
  const temporadas = (estado.temporadas || []).map((s) => `<div class="mm-temporada">
      <b class="mm-ano">${esc(s.ano)}</b>
      <span>🏆 Campeão geral: <b>${esc(s.campeaoGeral || "—")}</b></span>
      <span class="mm-divs">${Object.entries(s.campeoesPorDivisao || {}).map(([k, v]) => `${esc(k)}: <b>${esc(v)}</b>`).join(" · ")}</span>
    </div>`);
  const corpo = cards.length || temporadas.length
    ? `${cards.length ? `<div class="mm-titulos">${cards.join("")}</div>` : ""}${temporadas.length ? `<div class="mm-temporadas">${temporadas.join("")}</div>` : ""}`
    : '<p class="fb-vazio">Nenhum campeão ainda.</p>';
  const aviso = estado.erroCampeoes && cards.length ? '<p class="mm-info">Os títulos antigos só ficam guardados depois de liberar "futebolHistorico" nas regras do Firestore.</p>' : "";
  return `<section class="bloco mm-campeoes"><div class="titulo-bloco"><h2>Campeões</h2><span>${cards.length + temporadas.length}</span></div>${corpo}${aviso}</section>`;
}

ganchos.matamata = () => `
  ${campeoesHtml()}
  <div class="fb-chips">${Object.entries(TORNEIOS).map(([k, r]) => `<button class="fb-chip ${k === torneio ? "ativo" : ""}" onclick="futebol.torneio('${k}')">${r}</button>`).join("")}</div>
  <section class="bloco mm"><div class="titulo-bloco"><h2>Mata-mata — ${esc(TORNEIOS[torneio])}</h2></div>${chaveHtml()}</section>`;

window.futebol = Object.assign(window.futebol || {}, {
  torneio(t) { torneio = t; render(); },
});
