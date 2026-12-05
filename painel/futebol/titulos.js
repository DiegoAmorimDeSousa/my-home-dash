// Sub-aba Títulos: quadro de honra contado desde que o histórico começou —
// mais títulos, mais vices, sobe e desce, nunca caiu, nunca jogou a A.
import { ganchos, escudoHtml, listaDeCampeoes } from "./tela.js";
import { estado } from "./estado.js";
import { quadroDeHonra } from "./logica.js";
import { esc } from "../util.js";

const dataBr = (dia) => (dia ? dia.split("-").reverse().join("/") : "");

function barras(titulo, lista, vazio, cor) {
  const top = lista.slice(0, 10);
  const max = top[0]?.total || 1;
  const corpo = top.length ? top.map((x, i) => `<div class="tt-linha">
      <span class="tt-pos">${i + 1}</span>${escudoHtml(x.time, "tt-escudo")}
      <span class="tt-nome">${esc(x.nome)}${x.onde ? `<small>${x.onde.map(esc).join(" · ")}</small>` : ""}</span>
      <span class="tt-barra"><i style="width:${((x.total / max) * 100).toFixed(1)}%;background:${cor}"></i></span>
      <b class="tt-num">${x.total}</b>
    </div>`).join("") : `<p class="fb-vazio">${vazio}</p>`;
  return `<section class="bloco"><div class="titulo-bloco"><h2>${titulo}</h2>${lista.length > 10 ? `<span>10 de ${lista.length}</span>` : ""}</div>${corpo}</section>`;
}

function grade(titulo, lista, vazio, nota = "") {
  const corpo = lista.length ? `<div class="tt-grade">${lista.map((x) => `<span class="tt-chip">${escudoHtml(x.time, "tt-escudo")}${esc(x.nome)}</span>`).join("")}</div>`
    : `<p class="fb-vazio">${vazio}</p>`;
  return `<section class="bloco"><div class="titulo-bloco"><h2>${titulo}</h2><span>${lista.length ? `${lista.length} times` : ""}</span></div>${nota}${corpo}</section>`;
}

ganchos.titulos = () => {
  const times = estado.times || [];
  const q = quadroDeHonra(estado.carreira, listaDeCampeoes().lista, times);
  const semTemporada = "Aparece depois da 1ª temporada encerrada.";
  const desde = estado.carreira?.desde || "2026-12-04";
  const porPais = (lista) => ["Brasil", "Mundo"].map((p) => [p, lista.filter((x) => x.time?.pais === p)]).filter(([, l]) => l.length);
  return `<p class="mm-info">Contando desde ${esc(dataBr(desde))} · ${q.temporadas} temporada${q.temporadas === 1 ? "" : "s"} encerrada${q.temporadas === 1 ? "" : "s"} · ligas (1º lugar de cada divisão) + mata-matas</p>
    <div class="tt-colunas">
      ${barras("🏆 Mais títulos", q.titulos, "Nenhum título ainda.", "var(--diego)")}
      ${barras("🥈 Mais vices", q.vices, "Nenhum vice ainda.", "var(--bia)")}
      ${barras("⬆ Mais acessos", q.subidas, q.temporadas ? "Ninguém subiu ainda." : semTemporada, "var(--dois)")}
      ${barras("⬇ Mais rebaixamentos", q.quedas, q.temporadas ? "Ninguém caiu ainda." : semTemporada, "var(--perigo)")}
    </div>
    ${q.temporadas
      ? porPais(q.nuncaCaiu).map(([p, l]) => grade(`🛡 Nunca caiu — ${p}`, l, "")).join("")
      : grade("🛡 Nunca caiu", [], semTemporada)}
    ${porPais(q.nuncaA).map(([p, l]) => grade(`🚫 Nunca jogou a ${p} A`, l, "")).join("") || grade("🚫 Nunca jogou a Série A", [], "Todo mundo já jogou a A.")}`;
};
