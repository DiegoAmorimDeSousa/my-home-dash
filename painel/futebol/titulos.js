// Sub-aba Títulos: quadro de honra contado desde que o histórico começou —
// mais títulos, mais vices, sobe e desce, nunca caiu, nunca jogou a A.
import { ganchos, escudoHtml, listaDeCampeoes } from "./tela.js";
import { estado } from "./estado.js";
import { quadroDeHonra } from "./logica.js";
import { TEMPORADAS_ANTIGAS } from "./titulosAntigos.js";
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

// Campeões de cada temporada encerrada (gravados pelo "Encerrar temporada").
const ORDEM_DIV = ["Brasil-A", "Brasil-B", "Brasil-C", "Mundo-A", "Mundo-B", "Mundo-C"];
function temporadasHtml(oficiais) {
  if (!oficiais.length) return "";
  const porNome = Object.fromEntries((estado.times || []).map((t) => [t.nome, t]));
  const cartao = (s) => {
    const divs = Object.entries(s.campeoesPorDivisao || {})
      .sort(([a], [b]) => (ORDEM_DIV.indexOf(a) + 99) % 99 - (ORDEM_DIV.indexOf(b) + 99) % 99 || a.localeCompare(b));
    return `<div class="tt-temporada">
      <div class="tt-temp-topo"><b class="tt-ano">${esc(s.ano)}</b>${s.campeaoGeral ? `<span class="tt-geral">🏆 Campeão geral ${escudoHtml(porNome[s.campeaoGeral], "tt-escudo")}<b>${esc(s.campeaoGeral)}</b></span>` : ""}</div>
      <div class="tt-temp-divs">${Object.entries(s.mataMata || {}).map(([k, nome]) => `<span class="tt-chip"><small>Mata-mata ${esc(k[0].toUpperCase() + k.slice(1))}</small>${escudoHtml(porNome[nome], "tt-escudo")}${esc(nome)}</span>`).join("")}${divs.map(([d, nome]) => `<span class="tt-chip"><small>${esc(d.replace("-", " "))}</small>${escudoHtml(porNome[nome], "tt-escudo")}${esc(nome)}</span>`).join("")}</div>
    </div>`;
  };
  return `<section class="bloco"><div class="titulo-bloco"><h2>🏆 Campeões por temporada</h2><span>${oficiais.length}</span></div>${oficiais.map(cartao).join("")}</section>`;
}

ganchos.titulos = () => {
  const times = estado.times || [];
  const anosNovos = new Set((estado.temporadas || []).map((s) => String(s.ano)));
  const oficiais = [...(estado.temporadas || []), ...TEMPORADAS_ANTIGAS.filter((s) => !anosNovos.has(s.ano))];
  const q = quadroDeHonra(estado.carreira, listaDeCampeoes().lista, times, oficiais);
  const semTemporada = q.pendente ? "Registrando a temporada encerrada… aparece em instantes."
    : "Aparece depois da 1ª temporada encerrada.";
  const comSobeDesce = q.temporadas && !q.pendente;
  const desde = estado.carreira?.desde || "2026-12-04";
  const porPais = (lista) => ["Brasil", "Mundo"].map((p) => [p, lista.filter((x) => x.time?.pais === p)]).filter(([, l]) => l.length);
  return `<p class="mm-info">Títulos desde ${esc(TEMPORADAS_ANTIGAS.at(-1).ano)} · vices, acessos e quedas desde ${esc(dataBr(desde))} · ${q.temporadas} temporada${q.temporadas === 1 ? "" : "s"} encerrada${q.temporadas === 1 ? "" : "s"} · ligas (campeão de cada divisão e geral) + mata-matas</p>
    <div class="tt-colunas">
      ${barras("🏆 Mais títulos", q.titulos, "Nenhum título ainda.", "var(--diego)")}
      ${barras("🥈 Mais vices", q.vices, "Nenhum vice ainda.", "var(--bia)")}
      ${barras("⬆ Mais acessos", q.subidas, comSobeDesce ? "Ninguém subiu ainda." : semTemporada, "var(--dois)")}
      ${barras("⬇ Mais rebaixamentos", q.quedas, comSobeDesce ? "Ninguém caiu ainda." : semTemporada, "var(--perigo)")}
    </div>
    ${temporadasHtml(oficiais)}
    ${comSobeDesce
      ? porPais(q.nuncaCaiu).map(([p, l]) => grade(`🛡 Nunca caiu — ${p}`, l, "")).join("")
      : grade("🛡 Nunca caiu", [], semTemporada)}
    ${porPais(q.nuncaA).map(([p, l]) => grade(`🚫 Nunca jogou a ${p} A`, l, "")).join("") || grade("🚫 Nunca jogou a Série A", [], "Todo mundo já jogou a A.")}`;
};
