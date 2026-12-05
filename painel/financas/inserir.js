// Folha "Inserir gastos": uma ou várias linhas, mais um campo pra colar uma
// lista ("22/11 - Gasolina - 200 - cartão da mãe"). Grava tudo de uma vez
// (ou entram todos, ou nenhum). As linhas ficam guardadas até salvar, então
// fechar a folha sem querer não perde o que foi digitado.
import { estado } from "./estado.js";
import { lerLista, DONOS } from "./colar.js";
import { categoriasConhecidas, metodosConhecidos, metodoLabel, chaveMetodo } from "./categorias.js";
import { inserirTransacoes } from "./dados.js";
import { esc, brl } from "../util.js";
import { abrirFolha, fecharFolha, folhaAberta, avisar } from "../folha.js";

const CHAVE_DONO = "financas_ultimo_dono";
let linhas = [];
let proximoId = 1;
let salvando = false;

const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const donoPadrao = () => (DONOS.includes(localStorage.getItem(CHAVE_DONO)) ? localStorage.getItem(CHAVE_DONO) : "Diego");
const linhaVazia = (extra = {}) => ({ id: proximoId++, data: hojeISO(), descricao: "", valor: "", categoria: "", metodo: "debito", dono: donoPadrao(), ...extra });
const preenchida = (l) => l.descricao.trim() || String(l.valor).trim() !== "";
const valida = (l) => l.descricao.trim() && Number(l.valor) > 0 && l.data;

function opcoesMetodo(atual) {
  const lista = [...new Set(["debito", "credito", "cartao_mae", "pix", ...metodosConhecidos(estado.transacoes || []), chaveMetodo(atual)])]
    .filter((m) => m !== "indefinido");
  return lista.map((m) => `<option value="${esc(m)}" ${m === chaveMetodo(atual) ? "selected" : ""}>${esc(m === "pix" ? "Pix" : metodoLabel(m))}</option>`).join("");
}

function linhaHtml(l) {
  return `<div class="ng-linha" data-id="${l.id}">
    <input class="ng-desc" type="text" placeholder="Descrição" value="${esc(l.descricao)}" oninput="financas.ng.campo(${l.id},'descricao',this.value)" aria-label="Descrição">
    <input class="ng-valor" type="number" step="0.01" min="0" inputmode="decimal" placeholder="R$" value="${esc(l.valor)}" oninput="financas.ng.campo(${l.id},'valor',this.value)" aria-label="Valor">
    <button type="button" class="ng-remover" onclick="financas.ng.remover(${l.id})" aria-label="Remover linha">✕</button>
    <input class="ng-data" type="date" value="${esc(l.data)}" max="${hojeISO()}" onchange="financas.ng.campo(${l.id},'data',this.value)" aria-label="Data">
    <input class="ng-cat" type="text" list="ng-cats" placeholder="Categoria" value="${esc(l.categoria)}" oninput="financas.ng.campo(${l.id},'categoria',this.value)" aria-label="Categoria">
    <select class="ng-metodo" onchange="financas.ng.campo(${l.id},'metodo',this.value)" aria-label="Método">${opcoesMetodo(l.metodo)}</select>
    <select class="ng-dono" onchange="financas.ng.campo(${l.id},'dono',this.value)" aria-label="Quem">${DONOS.map((d) => `<option ${d === l.dono ? "selected" : ""}>${d}</option>`).join("")}</select>
  </div>`;
}

function textoBotao() {
  const validas = linhas.filter(valida);
  const total = validas.reduce((s, l) => s + Number(l.valor), 0);
  return validas.length > 1 ? `Salvar ${validas.length} gastos · ${brl(total)}` : "Salvar gasto";
}

const $f = (sel) => document.querySelector(`#folha ${sel}`);

function desenhar(msg = "", erro = false) {
  abrirFolha(`<h3>Inserir gastos</h3>
    <datalist id="ng-cats">${categoriasConhecidas(estado.transacoes || []).map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
    <div class="ng-linhas">${linhas.map(linhaHtml).join("")}</div>
    <button type="button" class="lg-mais ng-mais" onclick="financas.ng.adicionar()">+ Outra linha</button>
    <details class="ng-colar"><summary>Colar uma lista</summary>
      <p class="lg-sub">Uma linha por gasto, ex.: <code>22/11 - Gasolina - 200 - cartão da mãe</code></p>
      <textarea class="ng-texto" rows="4" placeholder="22/11 - Mercado - 154,30 - débito"></textarea>
      <button type="button" class="lg-secundario" onclick="financas.ng.colar()">Ler lista</button>
    </details>
    <p class="ng-msg ${erro ? "erro" : ""}" role="status">${esc(msg)}</p>
    <div class="lg-acoes">
      <button type="button" class="lg-secundario" onclick="folha.fechar()">Fechar</button>
      <button type="button" class="lg-principal ng-salvar" onclick="financas.ng.salvar()" ${salvando ? "disabled" : ""}>${textoBotao()}</button>
    </div>`);
}

function aviso(texto) {
  let el = document.getElementById("fn-ok");
  if (!el) { el = document.createElement("div"); el.id = "fn-ok"; el.className = "fn-ok"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.textContent = texto;
  el.classList.add("visivel");
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => el.classList.remove("visivel"), 4000);
}

export function abrirInserir() {
  if (!linhas.length) linhas = [linhaVazia()];
  desenhar();
  $f(".ng-linha:last-child .ng-desc")?.focus();
}

window.financas = window.financas || {};
window.financas.ng = {
  campo(id, campo, valor) {
    const l = linhas.find((x) => x.id === id);
    if (!l) return;
    l[campo] = valor;
    if (campo === "dono") localStorage.setItem(CHAVE_DONO, valor);
    $f(`.ng-linha[data-id="${id}"]`)?.classList.remove("invalida");
    const b = $f(".ng-salvar");
    if (b) b.textContent = textoBotao();
  },
  remover(id) {
    linhas = linhas.filter((l) => l.id !== id);
    if (!linhas.length) linhas.push(linhaVazia());
    desenhar();
  },
  adicionar() {
    const u = linhas[linhas.length - 1];
    linhas.push(linhaVazia(u ? { data: u.data, metodo: u.metodo, dono: u.dono } : {}));
    desenhar();
    $f(".ng-linha:last-child .ng-desc")?.focus();
  },
  colar() {
    const texto = $f(".ng-texto")?.value || "";
    const lidas = lerLista(texto, { hoje: new Date(), categorias: categoriasConhecidas(estado.transacoes || []), dono: donoPadrao() })
      .map((l) => ({ ...l, id: proximoId++ }));
    if (!lidas.length) return;
    linhas = [...linhas.filter(preenchida), ...lidas];
    desenhar(`${lidas.length} linha${lidas.length === 1 ? "" : "s"} lida${lidas.length === 1 ? "" : "s"}. Confira antes de salvar.`);
  },
  async salvar() {
    if (salvando) return;
    const prontas = linhas.filter(preenchida);
    const invalidas = prontas.filter((l) => !valida(l));
    const mostrar = (msg) => {
      desenhar(msg, true);
      invalidas.forEach((l) => $f(`.ng-linha[data-id="${l.id}"]`)?.classList.add("invalida"));
    };
    if (!prontas.length) { mostrar("Preencha pelo menos um gasto."); return; }
    if (invalidas.length) { mostrar("Cada gasto precisa de descrição e valor maior que zero."); return; }
    salvando = true;
    const b = $f(".ng-salvar");
    if (b) { b.disabled = true; b.textContent = "Salvando…"; }
    try {
      await inserirTransacoes(prontas);
      linhas = [];
      if (folhaAberta() && $f(".ng-linhas")) fecharFolha();
      aviso(prontas.length === 1 ? "Gasto salvo." : `${prontas.length} gastos salvos.`);
    } catch (e) {
      console.error("Inserir gastos:", e);
      salvando = false;
      const msg = e.code === "permission-denied"
        ? "O banco recusou: as regras do Firestore precisam liberar create em transacoes."
        : "Não consegui salvar. Confira a conexão e tente de novo.";
      if (folhaAberta() && $f(".ng-linhas")) desenhar(msg, true);
      else avisar({ titulo: "Os gastos não foram salvos", texto: `${msg} As linhas continuam na folha "Inserir gastos".` });
    } finally {
      salvando = false;
    }
  },
};
