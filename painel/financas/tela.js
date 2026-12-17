// Aba Finanças (nativa): Visão (mês atual, comparação de 3 meses, onde
// gastamos mais, movimentações) e Contas do mês, mais a folha de inserir gastos.
import { ouvirTransacoes } from "./dados.js";
import { comparacao, ranking, gastoPorDia, maioresCompras, resumoMes, mesesComDados, chaveMes, nomeMes, rotuloMes } from "./logica.js";
import { corPara } from "./categorias.js";
import { esc, brl } from "../util.js";
import { estado } from "./estado.js";
import { movimentacoesHtml } from "./movimentacoes.js";
import { abrirInserir } from "./inserir.js";
import { renderContas } from "./contas.js";

const $ = (id) => document.getElementById(id);

export { estado };
let iniciado = false;
let visivel = false;
let subAba = "visao";
let mesRanking = null; // null = mês atual
let mesDia = null; // null = mês atual
let diaEscolhido = null; // dia tocado no gráfico por dia

let pendente = false; // um redesenho ficou pra quando o campo em foco for solto

export function iniciarFinancasAba() {
  if (iniciado) return;
  iniciado = true;
  ouvirTransacoes((lista) => {
    estado.transacoes = lista;
    estado.erro = false;
    render();
  }, (e) => {
    console.error("Finanças:", e);
    estado.erro = true;
    render();
  });
}

export function financasVisivel(sim) {
  visivel = sim;
  // Um redesenho adiado pode ter ficado preso se o campo sumiu sem "blur".
  if (sim) { pendente = false; iniciarFinancasAba(); render(); }
}

// ── Visão ───────────────────────────────────────────────────────────────────
const curto = (chave) => nomeMes(chave).slice(0, 3).toLowerCase();

function variacao({ delta, pct }, classeExtra = "") {
  if (delta === 0) return `<span class="fn-var igual ${classeExtra}">igual</span>`;
  const subiu = delta > 0;
  const pctTxt = pct === null ? "—" : `${Math.abs(pct)}%`;
  return `<span class="fn-var ${subiu ? "subiu" : "desceu"} ${classeExtra}">${subiu ? "▲" : "▼"} ${brl(Math.abs(delta))} <small>(${pctTxt})</small></span>`;
}

function topoHtml(c) {
  const [m2, m1, atual] = c.meses;
  const total = c.linhas.find((l) => l.id === "total");
  const mae = c.linhas.find((l) => l.id === "mae");
  return `<section class="fn-topo">
    <div class="bloco fn-agora">
      <span class="fn-rotulo">${nomeMes(atual)} até agora</span>
      <b class="fn-grande">${brl(total.valores[2])}</b>
      <span class="fn-sub">${nomeMes(m1)} fechou em <b>${brl(total.valores[1])}</b> ${variacao(total)} <span class="fn-vs">vs ${nomeMes(m2).toLowerCase()}</span></span>
    </div>
    <div class="bloco fn-mae-topo">
      <span class="fn-rotulo">Cartão da mãe</span>
      <b class="fn-grande">${brl(mae.valores[2])}</b>
      <span class="fn-sub">${nomeMes(m1).toLowerCase()}: ${brl(mae.valores[1])} · ${nomeMes(m2).toLowerCase()}: ${brl(mae.valores[0])}</span>
    </div>
  </section>`;
}

function comparacaoHtml(c) {
  const linhas = c.linhas.map((l) => {
    const max = Math.max(...l.valores) || 1;
    const barras = l.valores.map((v, i) => `
      <div class="fn-barra-linha ${i === 2 ? "parcial" : ""}">
        <span class="fn-barra-mes">${curto(c.meses[i])}</span>
        <div class="fn-barra"><div style="width:${Math.max(0, (v / max) * 100).toFixed(1)}%"></div></div>
        <span class="fn-barra-valor">${brl(v)}${i === 2 ? " <small>até agora</small>" : ""}</span>
      </div>`).join("");
    return `<div class="fn-comp-linha fn-${l.id}">
      <div class="fn-comp-cab"><h3>${esc(l.rotulo)}</h3>${variacao(l)}</div>
      ${barras}
    </div>`;
  }).join("");
  return `<section class="bloco fn-comp">
    <div class="titulo-bloco"><h2>Gastamos mais ou menos?</h2><span>${nomeMes(c.meses[1])} vs ${nomeMes(c.meses[0]).toLowerCase()}</span></div>
    <div class="fn-comp-grade">${linhas}</div>
  </section>`;
}

const ddmm = (d) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

function top3Html(lista, mes) {
  const top = maioresCompras(lista, mes);
  if (!top.length) return "";
  return `<div class="fn-top3">
    <h3>Maiores compras</h3>
    ${top.map((c, i) => `<div class="fn-top3-item">
      <span class="fn-top3-pos">${i + 1}</span>
      <span class="fn-top3-nome"><b>${esc(c.descricao || "(sem descrição)")}</b>
        <small><i style="background:${corPara(c.categoria)}"></i>${esc(c.categoria)} · ${ddmm(c.data)}${c.dono ? ` · ${esc(c.dono)}` : ""}</small></span>
      <b class="fn-top3-valor">${brl(c.valor)}</b>
    </div>`).join("")}
  </div>`;
}

function rankingHtml(lista, hoje) {
  const meses = mesesComDados(lista, hoje);
  const mes = mesRanking && meses.includes(mesRanking) ? mesRanking : chaveMes(hoje);
  const itens = ranking(lista, mes);
  const total = resumoMes(lista, mes).total;
  const corpo = itens.length
    ? itens.map((r) => `<div class="fn-cat">
        <i style="background:${corPara(r.categoria)}"></i>
        <span class="fn-cat-nome">${esc(r.categoria)}</span>
        <div class="fn-cat-barra"><div style="width:${r.pct}%;background:${corPara(r.categoria)}"></div></div>
        <b>${brl(r.valor)}</b><span class="fn-cat-pct">${r.pct}%</span>
      </div>`).join("")
    : `<p class="fn-vazio">Nenhum gasto em ${nomeMes(mes).toLowerCase()}.</p>`;
  return `<section class="bloco fn-ranking">
    <div class="titulo-bloco"><h2>Onde gastamos mais</h2>
      <select class="fn-select" aria-label="Mês" onchange="financas.mesRanking(this.value)">
        ${meses.map((m) => `<option value="${m}" ${m === mes ? "selected" : ""}>${rotuloMes(m)}</option>`).join("")}
      </select></div>
    ${corpo}
    ${itens.length ? `<div class="fn-cat-total">Total de ${nomeMes(mes).toLowerCase()}: <b>${brl(total)}</b></div>` : ""}
    ${top3Html(lista, mes)}
  </section>`;
}

function porDiaHtml(lista, hoje) {
  const meses = mesesComDados(lista, hoje);
  const mes = mesDia && meses.includes(mesDia) ? mesDia : chaveMes(hoje);
  const r = gastoPorDia(lista, mes, hoje);
  const max = r.maior?.valor || 1;
  const escolhido = r.dias.find((d) => d.dia === diaEscolhido) || null;
  const barras = r.dias.map((d) => {
    const h = d.valor > 0 ? Math.max(3, (d.valor / max) * 100) : 0;
    const cls = [d.dia === r.maior?.dia ? "maior" : "", d.dia === escolhido?.dia ? "escolhido" : ""].join(" ").trim();
    return `<button class="fn-dia ${cls}" title="Dia ${d.dia}: ${brl(d.valor)}" aria-label="Dia ${d.dia}: ${brl(d.valor)}" onclick="financas.dia(${d.dia})">
      <span class="fn-dia-barra" style="height:${h.toFixed(1)}%"></span>
      <span class="fn-dia-num">${d.dia === 1 || d.dia % 5 === 0 ? d.dia : ""}</span>
    </button>`;
  }).join("");
  const destaque = escolhido
    ? `Dia ${escolhido.dia}: <b>${brl(escolhido.valor)}</b>`
    : r.maior ? `Dia mais caro: <b>${r.maior.dia}</b>, com <b>${brl(r.maior.valor)}</b>` : "";
  const corpo = r.total > 0
    ? `<div class="fn-dias" style="grid-template-columns:repeat(${r.dias.length}, 1fr)">${barras}</div>
      <div class="fn-dias-rodape"><span>${destaque}</span><span>Média por dia: <b>${brl(r.media)}</b></span></div>`
    : `<p class="fn-vazio">Nenhum gasto em ${nomeMes(mes).toLowerCase()}.</p>`;
  return `<section class="bloco fn-pordia">
    <div class="titulo-bloco"><h2>Gasto por dia</h2>
      <select class="fn-select" aria-label="Mês" onchange="financas.mesDia(this.value)">
        ${meses.map((m) => `<option value="${m}" ${m === mes ? "selected" : ""}>${rotuloMes(m)}</option>`).join("")}
      </select></div>
    ${corpo}
  </section>`;
}

function visaoHtml() {
  if (estado.erro) return '<div class="bloco"><p class="erro">Não consegui ler os gastos.</p></div>';
  if (!estado.transacoes) return '<div class="bloco"><p class="carregando">Carregando gastos…</p></div>';
  const hoje = new Date();
  const c = comparacao(estado.transacoes, hoje);
  return topoHtml(c) + comparacaoHtml(c) + porDiaHtml(estado.transacoes, hoje) + rankingHtml(estado.transacoes, hoje) + movimentacoesHtml();
}

export function render() {
  const raiz = $("financas-raiz");
  if (!raiz || !visivel) return;
  // Não redesenha por cima de um campo que está sendo digitado (filtros, contas).
  const foco = document.activeElement;
  if (foco && raiz.contains(foco) && foco.matches("input:not([type=checkbox]):not([type=radio]), textarea")) {
    if (!pendente) {
      pendente = true;
      // espera o toque que tirou o foco terminar, senão o clique cai num elemento já trocado
      foco.addEventListener("blur", () => setTimeout(() => { pendente = false; render(); }, 350), { once: true });
    }
    return;
  }
  raiz.innerHTML = `<div class="fn">
    <div class="fn-acoes">
      <div class="fn-subabas" role="tablist">
        <button role="tab" class="${subAba === "visao" ? "ativo" : ""}" onclick="financas.subAba('visao')">Visão</button>
        <button role="tab" class="${subAba === "contas" ? "ativo" : ""}" onclick="financas.subAba('contas')">Contas do mês</button>
      </div>
      <button class="fn-inserir" onclick="financas.inserir()">+ Inserir gastos</button>
    </div>
    <div id="fn-corpo" class="fn-corpo">${subAba === "visao" ? visaoHtml() : '<div id="fn-contas"></div>'}</div>
  </div>`;
  if (subAba === "contas") renderContas($("fn-contas"));
}

window.financas = Object.assign(window.financas || {}, {
  subAba(v) { subAba = v; render(); $("vista-financas")?.scrollTo?.(0, 0); },
  mesRanking(v) { mesRanking = v; render(); },
  mesDia(v) { mesDia = v; diaEscolhido = null; render(); },
  dia(n) { diaEscolhido = diaEscolhido === n ? null : n; render(); },
  inserir() { abrirInserir(); },
});

