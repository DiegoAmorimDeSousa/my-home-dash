// Sub-aba "Contas do mês" (orçamento do casal): salários e benefícios, resumo e
// reserva, contas com quem paga, checks de pago e "Dá pra comprar?".
// O cálculo fica em calculo.js; os documentos são "orcamento/m-AAAA-MM".
import {
  PESSOAS, r2, idMes, novoId, clonar, orcDocVazio, orcDocPlanilha, orcCopiaDe, calcularOrcamento,
} from "./calculo.js";
import { ouvirOrcamento, salvarOrcamento, atualizarOrcamento } from "./dados.js";
import { chaveMes, somarMes, rotuloMes } from "./logica.js";
import { sobraDoMes, comprasPossiveis } from "../casa/logica.js";
import { esc, brl } from "../util.js";
import { confirmar, avisar } from "../folha.js";
import { render } from "./tela.js";

const CLASSE = { Diego: "diego", Beatriz: "bia" };
const URGENCIA = { urgente: "Urgente", logo: "Logo", quando_der: "Quando der" };
const brlN = (v) => brl(Number(v) || 0);

let meses = null;           // id do documento → dados (null = carregando)
let erro = false;
let mesVisto = chaveMes(new Date());
let mesDeHoje = mesVisto; // na virada do mês, quem olhava o mês atual passa pro novo
let criando = false;
let itensCasa = null;
let ouvindo = false;

export function receberItens(itens) { itensCasa = itens; render(); }

function iniciar() {
  if (ouvindo) return;
  ouvindo = true;
  ouvirOrcamento((docs) => {
    meses = {};
    docs.forEach((d) => { meses[d.id] = d.data(); });
    erro = false;
    autoCriar();
    render();
  }, (e) => { console.error("Orçamento:", e); erro = true; render(); });
}

const docAtual = () => meses?.[idMes(mesVisto)];
const mesAnterior = (chave) => Object.values(meses || {}).filter((m) => m.mes && m.mes < chave).sort((a, b) => b.mes.localeCompare(a.mes))[0] || null;

// Mês atual sem registro nasce sozinho como cópia do mais recente.
function autoCriar() {
  const atual = chaveMes(new Date());
  if (meses[idMes(atual)] || criando) return;
  const origem = mesAnterior(atual);
  if (!origem) return; // primeiro uso: a tela oferece as opções
  criando = true;
  salvarOrcamento(idMes(atual), orcCopiaDe(origem, atual)).catch(console.error).finally(() => { criando = false; });
}

async function salvar(campos) {
  try { await atualizarOrcamento(idMes(mesVisto), campos); }
  catch (e) { console.error(e); avisar({ titulo: "Não consegui salvar", texto: "Confira a conexão e tente de novo." }); }
}

const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const opt = (v, l, atual) => `<option value="${esc(v)}" ${v === atual ? "selected" : ""}>${esc(l)}</option>`;

// ── partes da tela ──────────────────────────────────────────────────────────
function salariosHtml(d, c) {
  return PESSOAS.map((p) => {
    const s = d.salarios?.[p] || { salario: 0, extras: [] };
    const extras = (s.extras || []).map((e, i) => `
      <div class="ct-extra">
        <input type="text" value="${esc(e.nome)}" aria-label="Nome do benefício" onchange="financas.ct.extra('${p}',${i},'nome',this.value)">
        <input class="ct-num" type="number" step="0.01" inputmode="decimal" value="${esc(e.valor)}" aria-label="Valor do benefício" onchange="financas.ct.extra('${p}',${i},'valor',this.value)">
        <button class="ct-x" aria-label="Remover benefício" onclick="financas.ct.tirarExtra('${p}',${i})">✕</button>
      </div>`).join("");
    return `<div class="ct-pessoa ${CLASSE[p]}">
      <h3>${p}</h3>
      <label class="ct-linha"><span>Salário</span>
        <input class="ct-num" type="number" step="0.01" inputmode="decimal" value="${esc(s.salario)}" onchange="financas.ct.salario('${p}',this.value)"></label>
      ${extras}
      <button class="ct-link" onclick="financas.ct.novoExtra('${p}')">+ benefício (VA, Swile…)</button>
      <div class="ct-calc"><span>${c.pct}% pras contas</span><b>${brlN(c.orc[p])}</b></div>
      <div class="ct-calc"><span>${r2(100 - c.pct)}% livre</span><b>${brlN(c.livre[p])}</b></div>
      ${c.extras[p] ? `<div class="ct-calc"><span>Benefícios (fora do cálculo)</span><b>${brlN(c.extras[p])}</b></div>` : ""}
    </div>`;
  }).join("");
}

function resumoHtml(d, c) {
  const semDados = !(d.contas || []).length && PESSOAS.every((p) => !d.salarios?.[p]?.salario);
  return `<label class="ct-linha"><span>% do salário pras contas</span>
      <input class="ct-num" type="number" min="0" max="100" value="${c.pct}" onchange="financas.ct.pct(this.value)"></label>
    <div class="ct-calc"><span>Contas essenciais</span><b>${brlN(c.essenciais)}</b></div>
    <div class="ct-calc"><span>Contas diversas</span><b>${brlN(c.diversos)}</b></div>
    <div class="ct-calc ct-total"><span>Total do mês</span><b>${brlN(c.total)}</b></div>
    <label class="ct-linha ct-sep"><span>Reserva de emergência (6 meses de)</span>
      <select onchange="financas.ct.base(this.value)">${opt("essenciais", "só essenciais", d.baseReserva || "essenciais")}${opt("todas", "todas as contas", d.baseReserva)}</select></label>
    <div class="ct-reserva">${brlN(c.reserva)}</div>
    ${semDados ? `<button class="ct-link" onclick="financas.ct.criar('planilha')">Preencher com os dados da planilha</button>` : ""}`;
}

function contasHtml(d) {
  const grupo = (v) => opt("essencial", "Essencial", v) + opt("diverso", "Diversos", v);
  const resp = (v) => opt("proporcional", "Dividir (proporcional)", v) + opt("Diego", "Diego", v) + opt("Beatriz", "Beatriz", v);
  const linhas = (d.contas || []).map((ct) => `
    <div class="ct-conta">
      <input class="ct-conta-nome" type="text" value="${esc(ct.nome)}" aria-label="Nome da conta" onchange="financas.ct.conta('${esc(ct.id)}','nome',this.value)">
      <select aria-label="Grupo" onchange="financas.ct.conta('${esc(ct.id)}','grupo',this.value)">${grupo(ct.grupo)}</select>
      <select aria-label="Quem paga" onchange="financas.ct.conta('${esc(ct.id)}','responsavel',this.value)">${resp(ct.responsavel)}</select>
      <input class="ct-num" type="number" step="0.01" inputmode="decimal" value="${esc(ct.valor)}" aria-label="Valor" onchange="financas.ct.conta('${esc(ct.id)}','valor',this.value)">
      <button class="ct-x" aria-label="Excluir conta" onclick="financas.ct.excluir('${esc(ct.id)}')">✕</button>
    </div>`).join("") || '<p class="fn-vazio">Nenhuma conta cadastrada ainda.</p>';
  return `${linhas}
    <form class="ct-conta ct-nova" onsubmit="event.preventDefault(); financas.ct.adicionar(this)">
      <input class="ct-conta-nome" name="nome" type="text" placeholder="Nova conta (ex.: Condomínio)" aria-label="Nova conta">
      <select name="grupo" aria-label="Grupo">${grupo("essencial")}</select>
      <select name="responsavel" aria-label="Quem paga">${resp("proporcional")}</select>
      <input class="ct-num" name="valor" type="number" step="0.01" inputmode="decimal" placeholder="Valor" aria-label="Valor">
      <button type="submit" class="ct-add" aria-label="Adicionar conta">+</button>
    </form>`;
}

function pagamHtml(d, c) {
  return PESSOAS.map((p) => {
    const rows = c.linhas[p].map((l) => {
      const pago = !!d.pagos?.[`${l.contaId}__${p}`];
      return `<label class="ct-pg ${pago ? "pago" : ""}">
        <input type="checkbox" ${pago ? "checked" : ""} onchange="financas.ct.pago('${esc(l.contaId)}','${p}',this.checked)">
        <span class="ct-caixa"></span>
        <span class="ct-pg-nome">${esc(l.nome)}${l.fixa ? "" : ` <small>(parte de ${brlN(l.total)})</small>`}</span>
        <b>${brlN(l.valor)}</b>
      </label>`;
    }).join("") || '<p class="fn-vazio">Nada pra pagar.</p>';
    const usado = c.orc[p] > 0 ? Math.round((c.totais[p] / c.orc[p]) * 100) : 0;
    return `<section class="bloco ct-pagam ${CLASSE[p]}">
      <div class="titulo-bloco"><h2 class="ct-quem">${p} paga</h2><span>${brlN(c.pago[p])} de ${brlN(c.totais[p])}</span></div>
      ${rows}
      <div class="ct-rodape"><span>Total</span><b>${brlN(c.totais[p])}</b></div>
      <div class="ct-rodape"><span>Já pago / falta</span><span>${brlN(c.pago[p])} / <b>${brlN(c.falta[p])}</b></span></div>
      <div class="ct-rodape"><span>Sobra dos ${c.pct}% <small>(usou ${usado}%)</small></span><b class="ct-sobra ${c.sobra[p] < 0 ? "neg" : ""}">${brlN(c.sobra[p])}</b></div>
    </section>`;
  }).join("");
}

function comprasHtml(d) {
  const sobra = sobraDoMes(d);
  const topo = `<div class="titulo-bloco"><h2>Dá pra comprar?</h2><span class="ct-sobra ${sobra < 0 ? "neg" : ""}">${brlN(sobra)} sobram</span></div>
    <p class="ct-explica">Salários dos dois menos todas as contas do mês.</p>`;
  if (!itensCasa) return `<section class="bloco ct-compras">${topo}<p class="carregando">Carregando listas da Casa…</p></section>`;
  const { cabem, faltam, semValor } = comprasPossiveis(itensCasa, sobra);
  if (!cabem.length && !faltam.length && !semValor.length) return `<section class="bloco ct-compras">${topo}<p class="fn-vazio">Nenhum item aberto nas listas da Casa.</p></section>`;
  const linha = (i, direita) => `<div class="ct-item"><span>${esc(i.titulo)}${i.urgencia ? ` <small class="ct-urg ${esc(i.urgencia)}">${URGENCIA[i.urgencia] || ""}</small>` : ""}</span><span>${direita}</span></div>`;
  const secao = (titulo, html) => (html ? `<h4 class="ct-secao">${titulo}</h4>${html}` : "");
  return `<section class="bloco ct-compras">${topo}
    ${secao("Cabe no mês", cabem.map((i) => linha(i, `<b>${brlN(i.valorEstimado)}</b>`)).join(""))}
    ${secao("Ainda não dá", faltam.map(({ item, falta }) => linha(item, `<b>${brlN(item.valorEstimado)}</b> <small>faltam ${brlN(falta)}</small>`)).join(""))}
    ${secao("Sem valor estimado", semValor.map((i) => linha(i, "<small>adicione um valor na aba Casa</small>")).join(""))}
  </section>`;
}

export function renderContas(el) {
  iniciar();
  if (!el) return;
  const atual = chaveMes(new Date());
  if (atual !== mesDeHoje) {
    if (mesVisto === mesDeHoje) mesVisto = atual;
    mesDeHoje = atual;
    if (meses) autoCriar();
  }
  const nav = `<div class="ct-nav">
    <button onclick="financas.ct.mes(-1)" aria-label="Mês anterior">◀</button>
    <span>${rotuloMes(mesVisto)}</span>
    <button onclick="financas.ct.mes(1)" aria-label="Próximo mês" ${mesVisto >= atual ? "disabled" : ""}>▶</button>
  </div>`;
  if (erro) { el.innerHTML = nav + '<div class="bloco"><p class="erro">Não consegui ler as contas do mês.</p></div>'; return; }
  if (!meses) { el.innerHTML = nav + '<div class="bloco"><p class="carregando">Carregando contas…</p></div>'; return; }
  const d = docAtual();
  if (!d) {
    const origem = mesAnterior(mesVisto);
    el.innerHTML = `${nav}<div class="bloco ct-vazio">
      <p>Sem registro de ${rotuloMes(mesVisto)}.</p>
      <div class="ct-vazio-acoes">
        ${origem ? `<button class="lg-principal" onclick="financas.ct.criar('copiar')">Criar a partir de ${rotuloMes(origem.mes)}</button>` : ""}
        <button class="lg-secundario" onclick="financas.ct.criar('planilha')">Preencher com os dados da planilha</button>
        <button class="lg-secundario" onclick="financas.ct.criar('vazio')">Começar vazio</button>
      </div></div>`;
    return;
  }
  const c = calcularOrcamento(d);
  el.innerHTML = `<div class="ct">
    ${nav}
    <div class="ct-grade">
      <section class="bloco"><div class="titulo-bloco"><h2>Salários e benefícios</h2></div><div class="ct-pessoas">${salariosHtml(d, c)}</div></section>
      <section class="bloco"><div class="titulo-bloco"><h2>Resumo e reserva</h2></div>${resumoHtml(d, c)}</section>
    </div>
    <section class="bloco ct-contas"><div class="titulo-bloco"><h2>Contas do mês</h2><span>${c.pagas}/${c.totalLinhas} pagas</span></div>${contasHtml(d)}</section>
    <div class="ct-grade">${pagamHtml(d, c)}</div>
    ${comprasHtml(d)}
  </div>`;
}

// ── ações ───────────────────────────────────────────────────────────────────
const salariosCopia = () => clonar(docAtual().salarios || orcDocVazio(mesVisto).salarios);

window.financas = window.financas || {};
window.financas.ct = {
  mes(delta) {
    const nova = somarMes(mesVisto, delta);
    if (nova > chaveMes(new Date())) return;
    mesVisto = nova;
    render();
  },
  async criar(modo) {
    const chave = mesVisto;
    const origem = mesAnterior(chave);
    const dados = modo === "planilha" ? orcDocPlanilha(chave) : modo === "copiar" && origem ? orcCopiaDe(origem, chave) : orcDocVazio(chave);
    // "Preencher com a planilha" num mês que já existe só troca salários e contas.
    try {
      if (docAtual() && modo === "planilha") await atualizarOrcamento(idMes(chave), { salarios: dados.salarios, contas: dados.contas });
      else await salvarOrcamento(idMes(chave), dados);
    } catch (e) { console.error(e); avisar({ titulo: "Não consegui criar o mês", texto: "Confira a conexão e tente de novo." }); }
  },
  salario(p, v) { const s = salariosCopia(); s[p] = s[p] || { salario: 0, extras: [] }; s[p].salario = num(v); salvar({ salarios: s }); },
  novoExtra(p) { const s = salariosCopia(); (s[p].extras = s[p].extras || []).push({ nome: "Benefício", valor: 0 }); salvar({ salarios: s }); },
  extra(p, i, campo, v) { const s = salariosCopia(); if (!s[p]?.extras?.[i]) return; s[p].extras[i][campo] = campo === "valor" ? num(v) : v; salvar({ salarios: s }); },
  tirarExtra(p, i) { const s = salariosCopia(); s[p].extras.splice(i, 1); salvar({ salarios: s }); },
  pct(v) { const n = parseFloat(v); salvar({ pct: Math.min(100, Math.max(0, Number.isNaN(n) ? 70 : n)) }); },
  base(v) { salvar({ baseReserva: v }); },
  conta(id, campo, v) {
    const contas = clonar(docAtual().contas || []);
    const c = contas.find((x) => x.id === id);
    if (!c) return;
    c[campo] = campo === "valor" ? num(v) : v;
    salvar({ contas });
  },
  adicionar(form) {
    const nome = form.nome.value.trim();
    if (!nome) { form.nome.focus(); return; }
    const contas = clonar(docAtual().contas || []);
    contas.push({ id: novoId(), nome, grupo: form.grupo.value, responsavel: form.responsavel.value, valor: num(form.valor.value) });
    form.reset();
    document.activeElement?.blur();
    salvar({ contas });
  },
  async excluir(id) {
    const conta = (docAtual().contas || []).find((x) => x.id === id);
    if (!conta) return;
    const ok = await confirmar({ titulo: "Excluir conta?", texto: `${conta.nome} sai deste mês. Os próximos meses copiam o mês anterior.`, botao: "Excluir" });
    if (!ok) return;
    salvar({ contas: clonar(docAtual().contas).filter((x) => x.id !== id) });
  },
  pago(id, pessoa, marcado) { salvar({ [`pagos.${id}__${pessoa}`]: !!marcado }); },
};
